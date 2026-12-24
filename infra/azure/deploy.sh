#!/usr/bin/env bash
# Puts YallaBroker on Azure's free allowances: Azure SQL Database + Container Apps.
# Run it in Azure Cloud Shell (https://shell.azure.com, Bash). It asks for what it needs.
#
#   bash deploy.sh            first time, or to repeat a setup that stopped halfway
#   bash deploy.sh upgrade    new version of the site, same settings
#   bash deploy.sh ai-sheet   set the AI team's price sheet link
#
# Passwords are typed hidden, kept only in the app's secrets on Azure, and never printed.
set -euo pipefail
umask 077

GROUP="${GROUP:-yallabroker-trial}"
APP="${APP:-yallabroker}"
JOB="$APP-upgrade"
ENVIRONMENT="$APP-env"
DATABASE="YallaBroker"
IMAGE="${IMAGE:-ghcr.io/mbsharaf/yallabroker:latest}"
SQL_ADMIN="yallaadmin"
SQL_APP_USER="yalla_app"
# Tried in this order: new subscriptions cannot create a database in every region.
REGIONS="${REGIONS:-italynorth swedencentral germanywestcentral northeurope westeurope francecentral}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

ask() { # variable, question
  local value=""
  while [ -z "$value" ]; do read -r -p "$2: " value; done
  printf -v "$1" '%s' "$value"
}

ask_hidden() {
  local value=""
  while [ -z "$value" ]; do read -r -s -p "$2 (hidden): " value; echo; done
  printf -v "$1" '%s' "$value"
}

random_password() { python3 -c 'import secrets; print("Yb1-" + secrets.token_urlsafe(30))'; }

app_exists() { az containerapp show -g "$GROUP" -n "$APP" -o none 2>/dev/null; }

run_upgrade_job() {
  say "Preparing the database (a few minutes)"
  local execution status
  execution="$(az containerapp job start -g "$GROUP" -n "$JOB" --query name -o tsv)"
  for _ in $(seq 1 90); do
    status="$(az containerapp job execution show -g "$GROUP" -n "$JOB" --job-execution-name "$execution" --query properties.status -o tsv 2>/dev/null || true)"
    case "$status" in
      Succeeded) return 0 ;;
      Failed | Degraded | Stopped) fail "The database step ended as $status. Azure Portal > $JOB > Execution history shows why." ;;
    esac
    sleep 10
  done
  fail "The database step is still running after 15 minutes. See Azure Portal > $JOB."
}

upgrade() {
  app_exists || fail "The app is not there yet. Run: bash deploy.sh"
  # The digest pins the exact build, so the job and the app run the same one.
  local repository token digest
  repository="${IMAGE#ghcr.io/}"; repository="${repository%%:*}"
  token="$(curl -fsS "https://ghcr.io/token?scope=repository:$repository:pull" | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')"
  digest="$(curl -fsSI -H "Authorization: Bearer $token" \
    -H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json' \
    "https://ghcr.io/v2/$repository/manifests/${IMAGE##*:}" | tr -d '\r' | awk -F': ' 'tolower($1)=="docker-content-digest"{print $2}')"
  [ -n "$digest" ] || fail "Could not read the newest image."
  az containerapp job update -g "$GROUP" -n "$JOB" --image "ghcr.io/$repository@$digest" -o none
  run_upgrade_job
  az containerapp update -g "$GROUP" -n "$APP" --image "ghcr.io/$repository@$digest" -o none
  say "Done: the newest version is running."
}

set_ai_sheet_link() {
  app_exists || fail "The app is not there yet. Run: bash deploy.sh"
  local link
  ask link "Price sheet link from the AI team (https://...)"
  [[ "$link" == https://* ]] || fail "The link must start with https://"
  az containerapp update -g "$GROUP" -n "$APP" --set-env-vars "AI_PARSING_WEBHOOK_URL=$link" -o none
  say "Done."
}

create_sql_server() {
  SQL_SERVER="$(az sql server list -g "$GROUP" --query '[0].name' -o tsv)"
  if [ -n "$SQL_SERVER" ]; then
    REGION="$(az sql server show -g "$GROUP" -n "$SQL_SERVER" --query location -o tsv | tr -d ' ' | tr '[:upper:]' '[:lower:]')"
    az sql server update -g "$GROUP" -n "$SQL_SERVER" --admin-password "$SQL_ADMIN_PASSWORD" -o none
    return
  fi

  SQL_SERVER="$APP-$(python3 -c 'import secrets; print(secrets.token_hex(4))')"
  for REGION in $REGIONS; do
    say "Database server in $REGION"
    if az sql server create -g "$GROUP" -n "$SQL_SERVER" -l "$REGION" \
      --admin-user "$SQL_ADMIN" --admin-password "$SQL_ADMIN_PASSWORD" --minimal-tls-version 1.2 -o none; then
      return
    fi
  done
  fail "No region accepted a database server. Try others: REGIONS='uksouth polandcentral' bash deploy.sh"
}

create_database() {
  # 0.0.0.0 means "services inside Azure": the free app plan has no fixed address to allow instead.
  az sql server firewall-rule create -g "$GROUP" -s "$SQL_SERVER" -n azure-services \
    --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0 -o none
  if ! az sql db show -g "$GROUP" -s "$SQL_SERVER" -n "$DATABASE" -o none 2>/dev/null; then
    say "Free database"
    az sql db create -g "$GROUP" -s "$SQL_SERVER" -n "$DATABASE" --edition GeneralPurpose --family Gen5 \
      --capacity 2 --compute-model Serverless --use-free-limit true --free-limit-exhaustion-behavior AutoPause \
      --backup-storage-redundancy Local -o none
  fi
  [ "$(az sql db show -g "$GROUP" -s "$SQL_SERVER" -n "$DATABASE" --query useFreeLimit -o tsv)" = "true" ] \
    || fail "The database is not on the free allowance. Delete it in Azure Portal so that it costs nothing, then run this again."
}

create_app_login() {
  say "Limited database login for the site"
  local sql="$WORK/login.sql"
  cat > "$sql" <<SQL
IF DATABASE_PRINCIPAL_ID(N'$SQL_APP_USER') IS NULL
    CREATE USER [$SQL_APP_USER] WITH PASSWORD = N'$SQL_APP_PASSWORD';
ELSE
    ALTER USER [$SQL_APP_USER] WITH PASSWORD = N'$SQL_APP_PASSWORD';
ALTER ROLE db_datareader ADD MEMBER [$SQL_APP_USER];
ALTER ROLE db_datawriter ADD MEMBER [$SQL_APP_USER];
GRANT EXECUTE TO [$SQL_APP_USER];
SQL
  SQLCMDPASSWORD="$SQL_ADMIN_PASSWORD" sqlcmd -S "tcp:$SQL_SERVER.database.windows.net,1433" -d "$DATABASE" \
    -U "$SQL_ADMIN" -N -l 60 -b -i "$sql"
}

install() {
  command -v python3 > /dev/null || fail "python3 is missing. Use Azure Cloud Shell."
  command -v sqlcmd > /dev/null || fail "sqlcmd is missing. Use Azure Cloud Shell."
  app_exists && fail "The site is already there. For a new version run: bash deploy.sh upgrade"

  say "The first platform administrator (if an earlier run already made one, that password stays)"
  ask ADMIN_EMAIL "Administrator email"
  ask_hidden ADMIN_PASSWORD "Administrator password: 10+ characters with a capital letter, a small letter and a digit"
  python3 - "$ADMIN_PASSWORD" <<'PY' || fail "That password is too weak."
import re, sys
p = sys.argv[1]
sys.exit(0 if 10 <= len(p) <= 128 and all(re.search(c, p) for c in ("[A-Z]", "[a-z]", "[0-9]")) else 1)
PY

  say "Email: a Gmail account made for this trial"
  ask MAIL_USER "Gmail address"
  ask_hidden MAIL_PASSWORD "Gmail app password"
  MAIL_PASSWORD="${MAIL_PASSWORD// /}"

  say "Files: Cloudflare R2"
  ask R2_ENDPOINT "S3 API address (https://....r2.cloudflarestorage.com)"
  R2_ENDPOINT="$(python3 -c 'import sys,urllib.parse as u; p=u.urlparse(sys.argv[1]); print(f"https://{p.netloc}" if p.scheme=="https" and p.netloc else "")' "$R2_ENDPOINT")"
  [ -n "$R2_ENDPOINT" ] || fail "The address must start with https://"
  ask R2_BUCKET "Bucket name"
  ask R2_KEY "Access Key ID"
  ask_hidden R2_SECRET "Secret Access Key"

  SQL_ADMIN_PASSWORD="$(random_password)"
  SQL_APP_PASSWORD="$(random_password)"

  say "Turning on the Azure services (a few minutes the first time)"
  az extension add --name containerapp --upgrade --only-show-errors -o none
  for provider in Microsoft.App Microsoft.Sql Microsoft.OperationalInsights; do
    az provider register -n "$provider" --wait -o none
  done
  az group create -n "$GROUP" -l "${REGIONS%% *}" -o none

  create_sql_server
  create_database

  if ! az containerapp env show -g "$GROUP" -n "$ENVIRONMENT" -o none 2>/dev/null; then
    say "Place for the site"
    az containerapp env create -g "$GROUP" -n "$ENVIRONMENT" -l "$REGION" --logs-destination none -o none
  fi
  ENVIRONMENT_ID="$(az containerapp env show -g "$GROUP" -n "$ENVIRONMENT" --query id -o tsv)"
  HOST="$APP.$(az containerapp env show -g "$GROUP" -n "$ENVIRONMENT" --query properties.defaultDomain -o tsv)"

  export APP JOB REGION IMAGE HOST ENVIRONMENT_ID SQL_SERVER DATABASE SQL_ADMIN SQL_APP_USER SQL_ADMIN_PASSWORD \
    SQL_APP_PASSWORD ADMIN_EMAIL ADMIN_PASSWORD MAIL_USER MAIL_PASSWORD R2_ENDPOINT R2_BUCKET R2_KEY R2_SECRET
  curl -fsSL "${TEMPLATE_URL:-https://raw.githubusercontent.com/MBSharaf/yallaBroker/main/infra/azure/containerapps.py}" -o "$WORK/containerapps.py"
  python3 "$WORK/containerapps.py" "$WORK"

  az containerapp job delete -g "$GROUP" -n "$JOB" --yes -o none 2>/dev/null || true
  az containerapp job create -g "$GROUP" -n "$JOB" --yaml "$WORK/job.yaml" -o none
  run_upgrade_job
  create_app_login

  say "Starting the site"
  az containerapp create -g "$GROUP" -n "$APP" --yaml "$WORK/app.yaml" -o none

  say "Done. The site: https://$HOST"
  cat <<TEXT
The first visit takes a minute or two while the server and the database wake up.

One step left, for uploading files: Cloudflare > R2 > $R2_BUCKET > Settings > CORS policy, paste this:

[{"AllowedOrigins":["https://$HOST"],"AllowedMethods":["GET","PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3600}]
TEXT
}

case "${1:-install}" in
  install) install ;;
  upgrade) upgrade ;;
  ai-sheet) set_ai_sheet_link ;;
  *) fail "Unknown step '$1'. Use: install, upgrade or ai-sheet." ;;
esac
