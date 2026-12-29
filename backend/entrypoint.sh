#!/bin/sh
set -e

echo "==> Waiting for PostgreSQL at ${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432} ..."
until pg_isready -h "${POSTGRES_HOST:-db}" -p "${POSTGRES_PORT:-5432}" -U "${POSTGRES_USER:-ahoum}" -q; do
  sleep 1
done
echo "==> PostgreSQL is ready."

echo "==> Applying database migrations ..."
python manage.py migrate --noinput
python manage.py createcachetable > /dev/null 2>&1 || true

echo "==> Collecting static files ..."
python manage.py collectstatic --noinput --clear > /dev/null

echo "==> Ensuring MinIO/S3 media bucket exists ..."
python manage.py init_storage || echo "!! Could not prepare storage bucket (uploads may fail)"

if [ -n "$DJANGO_SUPERUSER_EMAIL" ] && [ -n "$DJANGO_SUPERUSER_PASSWORD" ]; then
  echo "==> Ensuring superuser ${DJANGO_SUPERUSER_EMAIL} exists ..."
  python manage.py createsuperuser --noinput 2>/dev/null || true
fi

if [ "${SEED_DEMO_DATA:-0}" = "1" ]; then
  echo "==> Seeding demo data (idempotent) ..."
  python manage.py seed_demo
fi

echo "==> Starting application ..."
exec "$@"
