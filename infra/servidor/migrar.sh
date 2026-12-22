#!/usr/bin/env bash
# Corre las migraciones de dbmate contra la base indicada. Lo corre UNA PERSONA, a mano. Nunca el CI ni un agente.
# Usa "dbmate migrate" (aplica pendientes sin crear la base). sslrootcert (ruta local al CA) se pasa tal cual a dbmate/libpq.
# Uso: MIGRATOR_URL='postgres://ga_migrator:<clave>@<host>:5432/<base>?sslmode=verify-full&sslrootcert=/ruta/prod-ca-2021.crt' infra/servidor/migrar.sh [status|migrate|rollback]
# La URL va en la variable de entorno (no en la línea de comandos) para que no quede en el historial ni en `ps`.
# Requiere dbmate (npm i -g dbmate, o el del repo: node_modules/.bin/dbmate). Antes: db/bootstrap/roles.sql (ver README).
set -euo pipefail

: "${MIGRATOR_URL:?Define MIGRATOR_URL con la URL del rol ga_migrator}"
accion="${1:-status}"
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
dbmate="$raiz/node_modules/.bin/dbmate"
[ -x "$dbmate" ] || dbmate="$(command -v dbmate || true)"
[ -n "$dbmate" ] || { echo "No encuentro dbmate (npm ci en la raíz, o instálalo)"; exit 1; }

case "$accion" in
  status|migrate|rollback) ;;
  *) echo "Acción no válida: $accion (status|migrate|rollback)"; exit 1 ;;
esac

# La URL debe exigir TLS verificado (sslrootcert apunta al CA local, p. ej. el de Supabase) y no llevar clave visible en pantalla.
node -e '
const u = new URL(process.env.MIGRATOR_URL);
if (u.searchParams.get("sslmode") !== "verify-full") { console.error("MIGRATOR_URL debe llevar sslmode=verify-full"); process.exit(1); }
' || exit 1

host="$(node -e 'console.log(new URL(process.env.MIGRATOR_URL).hostname)')"
echo ">> dbmate ${accion} contra el host ${host}"
if [ "$accion" != "status" ]; then
  read -r -p "¿Continuar? (escribe si): " r
  [ "$r" = "si" ] || { echo "Cancelado"; exit 1; }
fi

DATABASE_URL="$MIGRATOR_URL" "$dbmate" \
  --migrations-dir "$raiz/db/migrations" \
  --migrations-table ga_meta.schema_migrations \
  --no-dump-schema \
  "$accion"
