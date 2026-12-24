"""Writes app.yaml and job.yaml for deploy.sh, from the values it exported.

The job upgrades the database with the owner login, then exits. The app signs in with a login
that can only read and write rows. Both files hold secrets: deploy.sh deletes them when it ends.
"""

import base64
import datetime
import json
import os
import pathlib
import secrets
import sys
import uuid

KEYS_PATH = "/keys"
PORT = 8080
KEY_YEARS = 10
# Azure's own front door reaches the container from these private ranges, and nothing else can reach it.
PRIVATE_NETWORKS = ["10.0.0.0/8", "100.64.0.0/10", "172.16.0.0/12", "192.168.0.0/16"]


def data_protection_key() -> str:
    """The key that encrypts two-step sign-in codes and AI secrets. It must outlive every restart."""
    now = datetime.datetime.now(datetime.timezone.utc)
    expires = now + datetime.timedelta(days=365 * KEY_YEARS)
    stamp = "%Y-%m-%dT%H:%M:%SZ"
    assembly = "Microsoft.AspNetCore.DataProtection, Version=10.0.0.0, Culture=neutral, PublicKeyToken=adb9793829ddae60"
    reader = "Microsoft.AspNetCore.DataProtection.AuthenticatedEncryption.ConfigurationModel.AuthenticatedEncryptorDescriptorDeserializer"
    master = base64.b64encode(secrets.token_bytes(64)).decode()
    return (
        '<?xml version="1.0" encoding="utf-8"?>'
        f'<key id="{uuid.uuid4()}" version="1">'
        f"<creationDate>{now.strftime(stamp)}</creationDate>"
        f"<activationDate>{now.strftime(stamp)}</activationDate>"
        f"<expirationDate>{expires.strftime(stamp)}</expirationDate>"
        f'<descriptor deserializerType="{reader}, {assembly}"><descriptor>'
        '<encryption algorithm="AES_256_CBC" /><validation algorithm="HMACSHA256" />'
        '<masterKey p4:requiresEncryption="true" xmlns:p4="http://schemas.asp.net/2015/03/dataProtection">'
        f"<value>{master}</value></masterKey></descriptor></descriptor></key>"
    )


def connection_string(user: str, password: str) -> str:
    # The free database sleeps when nobody uses it, so the first connection waits for it to wake.
    return (
        f"Server=tcp:{os.environ['SQL_SERVER']}.database.windows.net,1433;Database={os.environ['DATABASE']};"
        f"User ID={user};Password={password};Encrypt=True;TrustServerCertificate=False;"
        "Connect Timeout=60;ConnectRetryCount=6;ConnectRetryInterval=10"
    )


def settings() -> dict[str, str]:
    env = os.environ
    values = {
        # "Staging" keeps every production protection on, but allows the simulated payments of a trial.
        "ASPNETCORE_ENVIRONMENT": "Staging",
        "PAYMOB_USE_SANDBOX": "true",
        "AllowedHosts": env["HOST"],
        "Cors__AllowedOrigins__0": f"https://{env['HOST']}",
        "WEB_APP_BASE_URL": f"https://{env['HOST']}",
        "DATA_PROTECTION_KEYS_PATH": KEYS_PATH,
        "JWT_ISSUER": "YallaBroker",
        "JWT_AUDIENCE": "YallaBroker",
        "STORAGE_PROVIDER": "S3",
        "STORAGE_REGION": "auto",
        "STORAGE_ENDPOINT": env["R2_ENDPOINT"],
        "STORAGE_BUCKET": env["R2_BUCKET"],
        "SMTP_HOST": "smtp.gmail.com",
        "SMTP_PORT": "587",
        "SMTP_USER": env["MAIL_USER"],
        "EMAIL_FROM": env["MAIL_USER"],
        "CONTACT_EMAIL": env["ADMIN_EMAIL"],
    }
    values.update({f"ReverseProxy__KnownNetworks__{i}": net for i, net in enumerate(PRIVATE_NETWORKS)})
    return values


def shared_secrets() -> dict[str, tuple[str, str]]:
    env = os.environ
    return {
        "jwt-signing-key": ("JWT_SIGNING_KEY", secrets.token_urlsafe(64)),
        "ai-webhook-key": ("AI_WEBHOOK_MASTER_ENCRYPTION_KEY", secrets.token_urlsafe(48)),
        "storage-access-key": ("STORAGE_ACCESS_KEY", env["R2_KEY"]),
        "storage-secret-key": ("STORAGE_SECRET_KEY", env["R2_SECRET"]),
        "smtp-password": ("SMTP_PASSWORD", env["MAIL_PASSWORD"]),
    }


def template(values: dict[str, str], hidden: dict[str, tuple[str, str]], **container) -> dict:
    return {
        "containers": [
            {
                "name": "server",
                "image": os.environ["IMAGE"],
                "resources": {"cpu": 0.5, "memory": "1Gi"},
                "env": [{"name": n, "value": v} for n, v in values.items()]
                + [{"name": n, "secretRef": ref} for ref, (n, _) in hidden.items()],
                "volumeMounts": [{"volumeName": "keys", "mountPath": KEYS_PATH}],
                **container,
            }
        ],
        "volumes": [
            {
                "name": "keys",
                "storageType": "Secret",
                "secrets": [{"secretRef": "data-protection-key", "path": "key-main.xml"}],
            }
        ],
    }


def secret_list(hidden: dict[str, tuple[str, str]], key_file: str) -> list[dict]:
    return [{"name": ref, "value": value} for ref, (_, value) in hidden.items()] + [
        {"name": "data-protection-key", "value": key_file}
    ]


def main() -> None:
    env = os.environ
    folder = pathlib.Path(sys.argv[1])
    shared, key_file, values = shared_secrets(), data_protection_key(), settings()

    job_secrets = shared | {
        "database": ("SQL_SERVER_CONNECTION_STRING", connection_string(env["SQL_ADMIN"], env["SQL_ADMIN_PASSWORD"])),
        "admin-password": ("PLATFORM_ADMIN_PASSWORD", env["ADMIN_PASSWORD"]),
    }
    job_values = values | {"PLATFORM_ADMIN_EMAIL": env["ADMIN_EMAIL"], "Database__MigrateOnStartup": "true"}
    job = {
        "location": env["REGION"],
        "properties": {
            "environmentId": env["ENVIRONMENT_ID"],
            "configuration": {
                "triggerType": "Manual",
                "replicaTimeout": 900,
                "replicaRetryLimit": 2,
                "manualTriggerConfig": {"parallelism": 1, "replicaCompletionCount": 1},
                "secrets": secret_list(job_secrets, key_file),
            },
            "template": template(job_values, job_secrets, args=["--migrate-only"]),
        },
    }

    app_secrets = shared | {
        "database": ("SQL_SERVER_CONNECTION_STRING", connection_string(env["SQL_APP_USER"], env["SQL_APP_PASSWORD"])),
    }
    app = {
        "location": env["REGION"],
        "properties": {
            "managedEnvironmentId": env["ENVIRONMENT_ID"],
            "configuration": {
                "activeRevisionsMode": "Single",
                "ingress": {"external": True, "targetPort": PORT, "transport": "auto", "allowInsecure": False},
                "secrets": secret_list(app_secrets, key_file),
            },
            # One copy at most, and none while nobody uses the site: that keeps it inside the free allowance.
            "template": template(values, app_secrets) | {"scale": {"minReplicas": 0, "maxReplicas": 1}},
        },
    }

    # JSON is valid YAML, and it quotes every value safely.
    (folder / "job.yaml").write_text(json.dumps(job, indent=2), encoding="utf-8")
    (folder / "app.yaml").write_text(json.dumps(app, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
