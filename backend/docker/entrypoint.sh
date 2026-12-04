#!/bin/sh
# Container start-up: everything needed for `docker compose up` to work with no manual steps.
set -e
cd /var/www/html

if [ -z "$APP_KEY" ]; then
  echo "[entrypoint] APP_KEY not set - generating a temporary key (set APP_KEY in .env to keep it stable)."
  APP_KEY="base64:$(head -c 32 /dev/urandom | base64)"
  export APP_KEY
fi

php artisan package:discover --ansi

# MySQL is already healthy (compose depends_on: service_healthy), but retry briefly just in case.
tries=0
until php artisan migrate --force --no-interaction; do
  tries=$((tries + 1))
  if [ "$tries" -ge 10 ]; then
    echo "[entrypoint] database not reachable, giving up." >&2
    exit 1
  fi
  echo "[entrypoint] waiting for database... ($tries)"
  sleep 3
done

if [ "${SEED_DATABASE:-true}" = "true" ]; then
  php artisan db:seed --force --no-interaction   # idempotent
fi

php artisan config:cache

# artisan ran as root: hand runtime dirs back to the FPM user
chown -R www-data:www-data storage bootstrap/cache

exec "$@"
