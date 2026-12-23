#!/usr/bin/env bash
# Despliega la API en el servidor de staging. Lo corre UNA PERSONA desde la raíz del repo.
# Uso: infra/servidor/desplegar.sh <ip-o-nombre-del-servidor> [ruta-llave-ssh]
# Construye la imagen local (linux/amd64), la copia por ssh (sin registro de imágenes) y reinicia con compose.
# Retroceso: en el servidor queda ga-api:anterior (la imagen previa). Ver "Retroceder" en infra/README.md.
set -euo pipefail

servidor="${1:?Uso: $0 <ip-o-nombre-del-servidor> [ruta-llave-ssh]}"
llave="${2:-}"
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ssh_opts=(-o StrictHostKeyChecking=accept-new -o Port="${SSH_PUERTO:-2222}")
[ -n "$llave" ] && ssh_opts+=(-i "$llave")
destino="ubuntu@${servidor}"

# Solo se despliega lo que está en git: así la imagen corresponde a un commit.
if [ -n "$(git -C "$raiz" status --porcelain)" ]; then
  echo "El árbol de git tiene cambios sin commit. Haz commit (o stash) antes de desplegar." >&2
  exit 1
fi
etiqueta="ga-api:$(git -C "$raiz" rev-parse --short HEAD)"

echo ">> Construyendo ${etiqueta} (linux/amd64)"
docker build --platform linux/amd64 -f "$raiz/apps/api/Dockerfile" -t "$etiqueta" -t ga-api:actual "$raiz"

echo ">> Sincronizando docker-compose.yml y Caddyfile"
cf_cambio="$(ssh "${ssh_opts[@]}" "$destino" 'sha256sum /opt/ga/Caddyfile 2>/dev/null | cut -d" " -f1' || true)"
cf_nuevo="$(sha256sum "$raiz/infra/servidor/Caddyfile" | cut -d' ' -f1)"
scp "${ssh_opts[@]}" "$raiz/infra/servidor/docker-compose.yml" "$raiz/infra/servidor/Caddyfile" "${destino}:/opt/ga/"

echo ">> Guardando la imagen actual del servidor como ga-api:anterior"
ssh "${ssh_opts[@]}" "$destino" 'docker image inspect ga-api:actual >/dev/null 2>&1 && docker tag ga-api:actual ga-api:anterior || echo "(primer despliegue: no hay imagen anterior)"'

echo ">> Copiando la imagen (docker save | ssh docker load)"
docker save ga-api:actual | gzip | ssh "${ssh_opts[@]}" "$destino" 'gunzip | docker load'

echo ">> Reiniciando"
ssh "${ssh_opts[@]}" "$destino" 'bash -s' <<REMOTO
set -euo pipefail
cd /opt/ga
test -f .env || { echo "Falta /opt/ga/.env (cp .env.example .env)"; exit 1; }
test -f caddy.env || { echo "Falta /opt/ga/caddy.env (cp caddy.env.example caddy.env)"; exit 1; }
if [ ! -f rangos/cloudfront.caddy ]; then
  echo ">> Faltan los rangos de CloudFront: generándolos"
  sudo /usr/local/sbin/ga-actualizar-rangos-cloudfront.sh
fi
docker compose up -d --remove-orphans
if [ "${cf_cambio}" != "${cf_nuevo}" ]; then
  echo ">> El Caddyfile cambió: recargando Caddy"
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
fi
docker image prune -f >/dev/null
docker compose ps
REMOTO

echo ">> Listo. Prueba: curl -i https://<url-cloudfront>/api/v1/salud"
