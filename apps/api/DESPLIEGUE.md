# Despliegue de la API: IP real, Turnstile y proxies

## Cadena de confianza

```
Cliente → CloudFront → Caddy (Lightsail) → API (red interna Docker)
```

La IP del cliente alimenta el límite de peticiones de `POST /api/v1/reservaciones` y el campo `remoteip` de Turnstile.
Si se acepta un `X-Forwarded-For` falsificado, cualquiera evade el límite. Por eso la API **ignora** `X-Forwarded-For`
salvo que `TRUST_PROXY` declare qué proxies son de confianza (`false` por omisión; `true` se rechaza al arrancar).

### 1. CloudFront
- Añade al origen una **cabecera personalizada secreta** (p. ej. `X-Origin-Verify: <valor largo aleatorio>`). El valor
  vive en variables de entorno de Caddy y de CloudFront, nunca en el repo.
- Reenvía `X-Forwarded-For` (CloudFront lo añade con la IP del visitante).

### 2. Caddy
- Exige la cabecera secreta; sin ella responde 403 (así nadie puede saltarse CloudFront llamando al origen directo).
- Solo confía en los rangos de CloudFront (lista oficial `ip-ranges.json`, servicio `CLOUDFRONT`) y descarta el resto.
- Reescribe `X-Forwarded-For` con la IP real que Caddy calculó, para que la API no vea valores del cliente.

```caddyfile
{
	servers {
		trusted_proxies static <rangos de CloudFront>
		trusted_proxies_strict
	}
}

api.ejemplo.com {
	@sinSecreto not header X-Origin-Verify {env.ORIGIN_VERIFY}
	respond @sinSecreto 403

	reverse_proxy api:3100 {
		header_up X-Forwarded-For {client_ip}
		header_up -X-Origin-Verify
	}
}
```

`trusted_proxies_strict` hace que Caddy lea `X-Forwarded-For` de derecha a izquierda y se detenga en el primer valor
que no sea un proxy de confianza: lo que el cliente ponga a la izquierda no cuenta. Mantén la lista de CloudFront
actualizada (cambia con el tiempo).

### 3. API
- Variable `TRUST_PROXY` = la red Docker de Caddy (p. ej. `172.18.0.0/16`) o `1` (un salto). Con un solo salto, la API
  debe ser alcanzable **únicamente** desde Caddy.
- **Sin puerto publicado en el host**: en `docker-compose` usa `expose: ["3100"]`, nunca `ports:`. Solo la red interna
  Docker comparte Caddy y la API.
- El límite agrupa las IPv6 por /64.

### 4. Firewall de Lightsail
Solo entran **443** y **80** (80 solo para redirigir/ACME). Cierra 22 salvo desde tu IP, y nunca expongas 3100 ni 5432.

## Turnstile
- `TURNSTILE_SECRET` y `TURNSTILE_HOSTNAMES` (dominios del sitio) son obligatorios en producción.
- El widget debe declarar `action: "reservar"`; la API rechaza otras acciones y hostnames fuera de la lista.
- Sin secreto en desarrollo se usa un verificador falso y la API lo advierte en el log. Con `NODE_ENV=test` y
  `TURNSTILE_SECRET` definido la API no arranca.

## Límite de peticiones
`RATE_LIMIT_RESERVAS_MAX` (10) y `RATE_LIMIT_RESERVAS_VENTANA_MS` (60000). El contador está en memoria: con más de una
instancia de la API hace falta un store compartido (Redis).

## Subida de imágenes (S3)

`POST /api/v1/panel/imagenes/subida` (roles dueño y admin) devuelve un POST prefirmado de S3 para subir una imagen
de tour directo desde el navegador. Cuerpo: `{tipo_contenido: image/jpeg|image/png|image/webp, tamano_bytes: 1..5 MB, proposito: "tour"}`.
La API elige la clave (`tours/<uuid>.<ext>`), nunca el nombre del cliente. La política exige el `Content-Type` exacto
y `content-length-range` de 1 byte hasta el tamaño declarado (máximo 5 MB); caduca a los 5 minutos. Cada subida
queda en `ga.auditoria` (acción `subir_imagen`, solo la clave).

Variables (las tres son necesarias; si falta alguna el endpoint responde 503 `GA_SERVICIO_NO_DISPONIBLE` y la API arranca igual):
`S3_BUCKET_IMAGENES`, `S3_REGION`, `IMAGENES_URL_BASE` (https, p. ej. el dominio de CloudFront; `url_publica` = base + clave).
Credenciales: cadena por defecto del SDK, es decir el rol de la instancia (permiso `s3:PutObject` sobre `tours/*` del bucket).
El bucket debe permitir CORS desde el origen del panel para el POST del formulario (configuración del bucket, no de la API).
`IMAGENES_HOSTS_PERMITIDOS` (hostnames separados por comas; **obligatoria con NODE_ENV=production**): `imagen_url` y `galeria`
rechazan además URLs con `(`, `)`, `"`, `'`, `\` o espacios. Si se define, `imagen_url` y `galeria`
de tours y promociones solo aceptan esos hosts (siempre https).

## CORS

`CORS_ORIGENES` (lista de orígenes exactos separados por comas, p. ej. `https://clicklabprojects.github.io`).
Vacía por defecto: no se registra CORS (diseño final: sitio y API en el mismo dominio detrás de CloudFront).
Con orígenes: métodos GET, POST y PATCH; cabeceras `Authorization`, `Content-Type`, `Idempotency-Key`, `If-Match`;
se expone `ETag`; sin credenciales (cookies). Se rechaza `*`, rutas y comodines; en producción solo `https`.
Usar solo en staging/pruebas con el sitio en otro dominio.
