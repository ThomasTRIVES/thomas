#!/usr/bin/env bash
# Lance un PostgreSQL local jetable, imite le schéma auth de Supabase, applique les migrations, exécute tests/rls.sql
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
DIR=$(mktemp -d); chown postgres "$DIR" 2>/dev/null || true
RUN() { su postgres -c "$*" 2>/dev/null || bash -c "$*"; }
su postgres -c "$PGBIN/initdb -D $DIR/data -A trust >/dev/null"
su postgres -c "$PGBIN/pg_ctl -D $DIR/data -o '-p 54399 -k $DIR' -l $DIR/log -w start >/dev/null"
trap 'su postgres -c "$PGBIN/pg_ctl -D $DIR/data -m immediate stop >/dev/null" || true; rm -rf "$DIR"' EXIT
PSQL="$PGBIN/psql -h $DIR -p 54399 -U postgres -v ON_ERROR_STOP=1 -q"
cat > $DIR/stub.sql <<'SQL'
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
SQL
chmod -R a+rX "$DIR"; chmod a+rx "$DIR"
su postgres -c "$PSQL -f $DIR/stub.sql"
for f in migrations/*.sql; do echo "-> $f"; su postgres -c "$PSQL -f $PWD/$f"; done
for t in rls rls_0002 rls_0003 rls_0004; do su postgres -c "$PGBIN/psql -h $DIR -p 54399 -U postgres -v ON_ERROR_STOP=1 -f $PWD/tests/$t.sql" 2>&1 | grep -E "ok:|ECHEC|ERROR|TOUS|DETAIL|LINE"; done
