#!/usr/bin/env bash
# Genera /opt/ga/rangos/cloudfront.caddy con los rangos de CloudFront que se conectan a los orígenes.
# Corre en el servidor (cloud-init y un cron semanal). Solo datos públicos de AWS.
set -euo pipefail
destino="${1:-/opt/ga/rangos/cloudfront.caddy}"
mkdir -p "$(dirname "$destino")"
tmp="$(mktemp)"
rangos="$(curl -fsS --max-time 30 https://ip-ranges.amazonaws.com/ip-ranges.json \
  | jq -r '[(.prefixes[] | select(.service=="CLOUDFRONT_ORIGIN_FACING") | .ip_prefix),
            (.ipv6_prefixes[] | select(.service=="CLOUDFRONT_ORIGIN_FACING") | .ipv6_prefix)] | unique | join(" ")')"
if [ -z "$rangos" ]; then
  echo "rangos de CloudFront vacíos; no se cambia nada" >&2
  exit 1
fi
printf 'trusted_proxies static %s\ntrusted_proxies_strict\n' "$rangos" > "$tmp"
chmod 644 "$tmp"
mv "$tmp" "$destino"
echo "rangos actualizados: $(wc -w <<<"$rangos")"
