#!/usr/bin/env bash
set -Eeuo pipefail

bootstrap_password=$(< /run/secrets/postgres_password)
owner_password=$(< /run/secrets/owner_password)
app_password=$(< /run/secrets/app_password)
backup_password=$(< /run/secrets/backup_password)
for password in "$bootstrap_password" "$owner_password" "$app_password" "$backup_password"; do
  if [[ "$password" == *$'\n'* || "$password" == *$'\r'* ]]; then
    echo 'Database role passwords must be single-line values' >&2
    exit 1
  fi
  if [[ "${password,,}" == *replace* ]]; then
    echo 'Database role passwords must not contain placeholders' >&2
    exit 1
  fi
done
if (( ${#bootstrap_password} < 32 || ${#owner_password} < 32 || ${#app_password} < 32 || ${#backup_password} < 32 )); then
  echo 'Database role passwords must each contain at least 32 bytes' >&2
  exit 1
fi
if [[ "$bootstrap_password" == "$owner_password" || "$bootstrap_password" == "$app_password" || "$bootstrap_password" == "$backup_password" \
  || "$owner_password" == "$app_password" || "$owner_password" == "$backup_password" || "$app_password" == "$backup_password" ]]; then
  echo 'Database role passwords must all be different' >&2
  exit 1
fi
unset bootstrap_password
export ALSVID_OWNER_PASSWORD="$owner_password" ALSVID_APP_PASSWORD="$app_password" ALSVID_BACKUP_PASSWORD="$backup_password"
unset owner_password app_password backup_password

psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=ON_ERROR_STOP=1 \
  --set=database_name="$POSTGRES_DB" \
  --set=owner_user="$ALSVID_DATABASE_USER" \
  --set=app_user="$ALSVID_APP_USER" \
  --set=backup_user="$ALSVID_BACKUP_USER" <<'SQL'
\getenv owner_password ALSVID_OWNER_PASSWORD
\getenv app_password ALSVID_APP_PASSWORD
\getenv backup_password ALSVID_BACKUP_PASSWORD
CREATE ROLE :"owner_user" LOGIN PASSWORD :'owner_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER DATABASE :"database_name" OWNER TO :"owner_user";
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE :"backup_user" LOGIN PASSWORD :'backup_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE :"backup_user" SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE :"database_name" TO :"owner_user", :"app_user", :"backup_user";
SQL

unset ALSVID_OWNER_PASSWORD ALSVID_APP_PASSWORD ALSVID_BACKUP_PASSWORD
