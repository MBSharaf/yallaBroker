"""Tries a server image the way Azure runs it, before anybody deploys it.

    python3 infra/azure/smoke_test.py <image>        needs Docker

It starts a throwaway SQL Server, runs the upgrade job with the owner login, then the site with the
limited login, both with the settings containerapps.py writes. Everything it starts is removed.
"""

import base64
import hashlib
import hmac
import json
import os
import pathlib
import re
import secrets
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).parent
SQL_IMAGE = "mcr.microsoft.com/mssql/server:2022-latest"
HOST = "trial.example.com"
ADMIN_EMAIL = "admin@example.com"
START_SECONDS = 120


class Browser:
    """Calls the site as Azure's front door does: plain http inside, https and the real host outside."""

    def __init__(self, address: str):
        self.address = address
        self.token = None

    def call(self, path: str, body: dict | None = None, method: str | None = None) -> tuple[int, dict, str]:
        headers = {
            "Host": HOST,
            "X-Forwarded-Proto": "https",
            "X-Forwarded-For": "203.0.113.7",
            "X-Client-Platform": "ios",
            "X-Device-Id": "smoke-test-device",
            "Content-Type": "application/json",
        }
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.address + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                return answer.status, dict(answer.headers), answer.read().decode()
        except urllib.error.HTTPError as error:
            return error.code, dict(error.headers), error.read().decode()

    def wait_until_ready(self) -> None:
        for _ in range(START_SECONDS):
            try:
                if self.call("/health/ready")[0] == 200:
                    return
            except OSError:
                pass
            time.sleep(1)
        raise SystemExit("FAILED: the site did not become ready")


def expect(what: str, condition: bool, detail: object = "") -> None:
    if not condition:
        raise SystemExit(f"FAILED: {what} {detail}")
    print(f"ok: {what}")


def sign_in_code(key: str) -> str:
    raw = base64.b32decode(key.replace(" ", "").upper() + "=" * (-len(key.replace(" ", "")) % 8))
    digest = hmac.new(raw, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    at = digest[-1] & 15
    return f"{(struct.unpack('>I', digest[at:at + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def check_site(site: Browser) -> None:
    status, headers, page = site.call("/portal/chat")
    expect("a page address opens the website", status == 200 and '<div id="root">' in page, status)
    asset = re.search(r'src="(/assets/[^"]+\.js)"', page)
    expect("the website's code loads", asset is not None and site.call(asset.group(1))[0] == 200)
    expect("https only is announced", "Strict-Transport-Security" in headers, headers)
    expect("the API answers", site.call("/api/v1/system/info")[0] == 200)
    expect("an unknown API address is a 404", site.call("/api/v1/nothing")[0] == 404)
    expect("API docs are closed", '"openapi"' not in site.call("/openapi/v1.json")[2])
    expect("company data needs a sign-in", site.call("/api/v1/chat/conversations")[0] == 401)


def check_admin(site: Browser, password: str) -> str:
    """The administrator signs in and turns on two steps. Returns the key for the next sign-in."""
    status, _, text = site.call("/api/v1/auth/login", {"email": ADMIN_EMAIL, "password": password})
    expect("the first administrator signs in", status == 200, status)
    site.token = json.loads(text)["accessToken"]
    expect("an administrator without two steps reaches nothing", site.call("/api/v1/admin/companies")[0] == 403)
    status, _, text = site.call("/api/v1/auth/mfa/setup", method="POST")
    expect("two-step sign-in starts", status == 200, status)
    key = json.loads(text)["manualEntryKey"]
    status, _, _ = site.call("/api/v1/auth/mfa/verify", {"code": sign_in_code(key)})
    expect("two-step sign-in turns on", 200 <= status < 300, status)
    return key


def check_after_restart(site: Browser, password: str, key: str) -> None:
    site.token = None
    status, _, text = site.call(
        "/api/v1/auth/login", {"email": ADMIN_EMAIL, "password": password, "mfaCode": sign_in_code(key)}
    )
    token = json.loads(text).get("accessToken") if status == 200 else None
    expect("two-step sign-in still works after a restart", token is not None, status)
    site.token = token
    expect("the administrator sees the companies", site.call("/api/v1/admin/companies")[0] == 200)


def write_settings(folder: pathlib.Path, image: str, **values: str) -> tuple[dict, dict]:
    defaults = {
        "IMAGE": image, "HOST": HOST, "REGION": "test", "ENVIRONMENT_ID": "test", "DATABASE": "YallaBroker",
        "SQL_ADMIN": "yallaadmin", "SQL_APP_USER": "yalla_app", "ADMIN_EMAIL": ADMIN_EMAIL,
        "MAIL_USER": "trial@example.com", "MAIL_PASSWORD": secrets.token_urlsafe(12),
        "R2_ENDPOINT": "https://storage.example.com", "R2_BUCKET": "trial",
        "R2_KEY": secrets.token_hex(16), "R2_SECRET": secrets.token_hex(32),
    }
    subprocess.run(
        [sys.executable, str(HERE / "containerapps.py"), str(folder)],
        env={**os.environ, **defaults, **values}, check=True,
    )
    return tuple(json.loads((folder / f"{name}.yaml").read_text(encoding="utf-8")) for name in ("job", "app"))


def settings_of(app: dict) -> tuple[dict[str, str], str]:
    """The environment variables of the container, and the content of its key file."""
    hidden = {s["name"]: s["value"] for s in app["properties"]["configuration"]["secrets"]}
    env = app["properties"]["template"]["containers"][0]["env"]
    return {e["name"]: e.get("value") or hidden[e["secretRef"]] for e in env}, hidden["data-protection-key"]


def docker(*args: str, **options) -> subprocess.CompletedProcess:
    return subprocess.run(["docker", *args], check=options.pop("check", True), text=True, **options)


def main() -> None:
    image, tag = sys.argv[1], secrets.token_hex(4)
    network, sql, server = f"yb-smoke-{tag}", f"yb-smoke-sql-{tag}", f"yb-smoke-server-{tag}"
    owner, limited, admin = (f"Yb1-{secrets.token_urlsafe(24)}" for _ in range(3))

    with tempfile.TemporaryDirectory() as temporary:
        folder = pathlib.Path(temporary)
        job, app = write_settings(
            folder, image, SQL_SERVER="sql", SQL_ADMIN_PASSWORD=owner, SQL_APP_PASSWORD=limited, ADMIN_PASSWORD=admin
        )

        def container_options(name: str, definition: dict) -> list[str]:
            env, key = settings_of(definition)
            # The only differences from Azure: the address of the database, and its self-made certificate.
            env["SQL_SERVER_CONNECTION_STRING"] = (
                env["SQL_SERVER_CONNECTION_STRING"]
                .replace("sql.database.windows.net", sql)
                .replace("TrustServerCertificate=False", "TrustServerCertificate=True")
            )
            keys = folder / name
            keys.mkdir()
            (keys / "key-main.xml").write_text(key, encoding="utf-8")
            keys.chmod(0o755)
            (keys / "key-main.xml").chmod(0o644)
            env_file = folder / f"{name}.env"
            env_file.write_text("".join(f"{n}={v}\n" for n, v in env.items()), encoding="utf-8")
            return ["--network", network, "--env-file", str(env_file), "-v", f"{keys}:/keys:ro"]

        def run_sql(login: str, password: str, database: str, script: str, check: bool = True) -> int:
            return docker(
                "exec", "-i", "-e", f"SQLCMDPASSWORD={password}", sql, "/opt/mssql-tools18/bin/sqlcmd",
                "-S", "localhost", "-U", login, "-d", database, "-C", "-b", "-l", "5",
                input=script, check=check, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            ).returncode

        try:
            docker("network", "create", network, stdout=subprocess.DEVNULL)
            docker("run", "-d", "--name", sql, "--network", network, "-e", "ACCEPT_EULA=Y",
                   "-e", f"MSSQL_SA_PASSWORD={owner}", SQL_IMAGE, stdout=subprocess.DEVNULL)
            for _ in range(START_SECONDS):
                if run_sql("sa", owner, "master", "SELECT 1", check=False) == 0:
                    break
                time.sleep(1)
            # Azure gives the owner login; a container has only "sa", which the server refuses on purpose.
            run_sql("sa", owner, "master", f"""
                CREATE DATABASE YallaBroker;
                GO
                CREATE LOGIN yallaadmin WITH PASSWORD = N'{owner}';
                CREATE LOGIN yalla_app WITH PASSWORD = N'{limited}';
                GO
                USE YallaBroker;
                CREATE USER yallaadmin FOR LOGIN yallaadmin;
                ALTER ROLE db_owner ADD MEMBER yallaadmin;
            """.replace("                ", ""))

            for turn in ("first", "second"):
                docker("run", "--rm", *container_options(f"job-{turn}", job), image, "--migrate-only")
                print(f"ok: the upgrade job finishes ({turn} run)")

            # The same rights as create_app_login in deploy.sh.
            run_sql("sa", owner, "YallaBroker", """
CREATE USER yalla_app FOR LOGIN yalla_app;
ALTER ROLE db_datareader ADD MEMBER yalla_app;
ALTER ROLE db_datawriter ADD MEMBER yalla_app;
GRANT EXECUTE TO yalla_app;
""")
            docker("run", "-d", "--name", server, *container_options("app", app), "-p", "127.0.0.1:18080:8080", image,
                   stdout=subprocess.DEVNULL)
            site = Browser("http://127.0.0.1:18080")
            site.wait_until_ready()
            check_site(site)
            key = check_admin(site, admin)
            docker("restart", server, stdout=subprocess.DEVNULL)
            site.wait_until_ready()
            check_after_restart(site, admin, key)
            logs = docker("logs", server, capture_output=True)
            denied = [line for line in (logs.stdout + logs.stderr).splitlines() if "permission was denied" in line]
            expect("the limited login is enough", not denied, denied[:3])
        except SystemExit:
            docker("logs", "--tail", "60", server, check=False)
            raise
        finally:
            docker("rm", "-f", server, sql, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            docker("network", "rm", network, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    print("The image is ready to deploy.")


if __name__ == "__main__":
    main()
