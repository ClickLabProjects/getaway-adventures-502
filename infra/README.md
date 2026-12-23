# Infraestructura de staging (AWS) - guía paso a paso

Esta carpeta describe el **staging** de la API en AWS (región `us-east-1`). **Nada se aplica solo**: una persona corre
`terraform apply` con sus credenciales. Ningún agente de IA lo ejecuta.

```
Navegador (GitHub Pages)
   │  https://<id>.cloudfront.net/api/*            https://<id>.cloudfront.net/tours/...
   ▼                                                       ▼
CloudFront ── /api/* ──► Lightsail 1 GB (Caddy :443 ──► API :3100)     └─► S3 privado (OAC)
                         exige X-Origin-Verify          Docker, red interna
                         │
                         └─► PostgreSQL: Supabase de dev (por omisión) o Lightsail administrada (producción)
Login: Cognito (Hosted UI, código + PKCE, MFA TOTP).  Captcha: Cloudflare Turnstile.
```

## Qué hay aquí

| Carpeta | Para qué |
|---|---|
| `bootstrap/` | Bucket S3 del estado de Terraform. Se aplica **una vez**, con estado local. |
| `modulos/servidor-api` | Instancia Lightsail Ubuntu 24.04 (1 GB), IP estática, firewall, llave SSH, script de arranque (user_data en bash). |
| `modulos/imagenes` | Bucket S3 privado + usuario IAM de la API (solo `s3:PutObject` en `tours/*`). |
| `modulos/cdn` | CloudFront: `/*` → S3 (OAC), `/api/*` → servidor (HTTPS a `<ip>.sslip.io`, cabecera `X-Origin-Verify`). |
| `modulos/cognito` | User pool del personal (sin registro público, MFA TOTP obligatorio) y app client PKCE. |
| `modulos/bd-lightsail` | **Opcional** (apagado en staging): PostgreSQL 17 administrada de Lightsail, privada, con respaldos. |
| `entornos/staging` | Une los módulos y publica los `outputs`. |
| `servidor/` | Archivos del servidor: `docker-compose.yml`, `Caddyfile`, `.env.example`, `caddy.env.example`, `desplegar.sh`, `migrar.sh`. |

Notas de diseño de staging:
- **Sin WAF** en CloudFront (ahorro de costo). Producción debe evaluarlo.
- **Sin dominio**: el origen usa `<ip-con-guiones>.sslip.io` (p. ej. `3-80-1-2.sslip.io`), un DNS público que resuelve a esa IP, y
  Caddy le saca certificado con Let's Encrypt. Aviso: Let's Encrypt limita certificados por dominio registrado y `sslip.io` lo
  comparten muchos usuarios; si Caddy no logra emitir, reintenta más tarde (o usa un dominio propio).
- El secreto `X-Origin-Verify` y la contraseña de la base opcional (`random_password`) **viven en el estado de Terraform**, que está
  en un bucket cifrado, versionado y privado. No compartas el estado.
- La instancia no tiene rol IAM: la API usa la access key del usuario de imágenes (solo `PutObject` sobre `tours/*`).
- **Origen compartido en staging**: el sitio vive en `clicklabprojects.github.io`, un origen `github.io` compartido con otros proyectos de la misma
  cuenta (cookies, almacenamiento y CORS comparten origen). Se acepta solo en staging; producción necesita dominio propio.
- Staging depende de `sslip.io` (DNS de terceros) para el nombre del origen; producción debe usar un dominio propio.
- El servidor tiene snapshots automáticos diarios de Lightsail (`AutoSnapshot`, últimos 7).
- Cambios al `user_data` no recrean el servidor (corre solo en el primer arranque). Para actualizar archivos del servidor usa `desplegar.sh`.

## 0. Requisitos

- Terraform >= 1.10 (o Docker: `docker run --rm -it -v "$PWD:/infra" -w /infra/... hashicorp/terraform:1.10 ...` con tus credenciales como variables de entorno).
- AWS CLI v2 con credenciales de la cuenta de desarrollo (`aws sts get-caller-identity` debe responder).
- Docker en tu equipo (construye la imagen), `ssh`/`scp`, `jq`, Node (para `npm ci`; trae `dbmate`) y `psql`.
- Una llave SSH (la privada nunca va a Terraform ni al repo). Recomendado RSA 4096: `ssh-keygen -t rsa -b 4096 -f ~/.ssh/ga502-staging`.
  Si prefieres ed25519, pruébalo antes: `aws lightsail import-key-pair --key-pair-name prueba-ed25519 --public-key-base64 "$(cat ~/.ssh/<llave>.pub)"`
  (si lo rechaza, usa RSA; borra la de prueba con `aws lightsail delete-key-pair --key-pair-name prueba-ed25519`).
- Confirma que los planes e imágenes existen en tu cuenta/región (los ids cambian con el tiempo):
  ```
  aws lightsail get-blueprints --query "blueprints[?blueprintId=='ubuntu_24_04'].blueprintId"
  aws lightsail get-bundles --query "bundles[?bundleId=='micro_3_0'].[bundleId,ramSizeInGb,price]"
  # producción (base administrada):
  aws lightsail get-relational-database-blueprints --query "blueprints[?blueprintId=='postgres_17'].blueprintId"
  aws lightsail get-relational-database-bundles --query "bundles[?bundleId=='micro_2_0'].[bundleId,ramSizeInGb,price]"
  ```
- Cuenta de Cloudflare (gratis) para Turnstile.

## 1. Bootstrap (una sola vez)

```
cd infra/bootstrap
cp terraform.tfvars.example terraform.tfvars   # pon un nombre de bucket único, p. ej. ga502-tfstate-7k3x9
terraform init
terraform apply
terraform output bucket_estado
```
El estado de esta carpeta queda en local (`terraform.tfstate`, ignorado por git). Guárdalo; solo describe el bucket.

## 2. Variables del entorno

```
cd infra/entornos/staging
cp backend.hcl.example backend.hcl            # bucket = el del paso 1
cp terraform.tfvars.example terraform.tfvars
```
Todos los comandos de Terraform corren desde `infra/entornos/staging` (o `infra/bootstrap` en el paso 1).
Edita `terraform.tfvars`:
- SSH escucha en el puerto **2222** (no 22: algunas redes bloquean el 22 de salida). `desplegar.sh` lo usa por omisión (`SSH_PUERTO` para cambiarlo).
- `ssh_cidr`: tu IP pública con `/32` (`curl -s https://checkip.amazonaws.com`). Si cambia tu IP, vuelve a aplicar.
- `clave_publica_ssh`: el contenido de `~/.ssh/ga502-staging.pub`.
- `prefijo_dominio_cognito`: único en la región (p. ej. `ga502-staging-7k3x9`).
- `crear_bd_lightsail = false` (la base de staging es externa).
- `origen_web` y `base_web` ya apuntan a `https://clicklabprojects.github.io` y `/getaway-adventures-502/` (el workflow compila con
  `BASE_PATH=/<repo>/`). Callback de Cognito: `https://clicklabprojects.github.io/getaway-adventures-502/admin/callback`; logout:
  `https://clicklabprojects.github.io/getaway-adventures-502/`. No se permite `http://localhost` en Cognito, CORS ni `CORS_ORIGENES`.
- El firewall solo admite SSH desde IPv4 con prefijo /24 o más estricto; la instancia es solo IPv4.

## 3. Plan y apply

```
terraform init -backend-config=backend.hcl
terraform plan                      # revisa: debe CREAR cosas, no destruir
terraform apply                     # muestra el plan otra vez y pide confirmación
```
No uses `-out`: un archivo de plan contiene los secretos (`ORIGIN_VERIFY`, etc.) en claro. Si generas uno, bórralo tras aplicar (`*.tfplan` está en `.gitignore`).
La distribución de CloudFront tarda ~5-10 min en desplegarse. Anota los outputs:
```
terraform output                          # todo menos lo sensible
terraform output -raw origin_verify       # valor de ORIGIN_VERIFY (sensible)
terraform output -raw api_env             # base del .env de la API (con marcadores < >)
```
Outputs: `cloudfront_url`, `ip_servidor`, `nombre_sslip`, `nombre_instancia`, `bucket_imagenes`, `usuario_iam_imagenes`,
`origin_verify` (sensible), `api_env`, `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `COGNITO_REGION`, `IMAGENES_URL_BASE`,
`IMAGENES_HOSTS_PERMITIDOS`, `VITE_API_URL`, `VITE_COGNITO_AUTHORITY`, `VITE_COGNITO_CLIENT_ID`, `VITE_COGNITO_DOMAIN`,
`bd_host` y `bd_clave_maestra` (solo con `crear_bd_lightsail = true`).

## 4. Access key del usuario de imágenes (a mano)

Terraform no la crea para que no quede en el estado.
```
aws iam create-access-key --user-name "$(terraform output -raw usuario_iam_imagenes)"
```
Guarda `AccessKeyId` y `SecretAccessKey` (se muestran una sola vez) para el `.env` del servidor. Para rotarla: crea otra, cambia el `.env`,
reinicia y borra la anterior (`aws iam delete-access-key`).

## 5. Turnstile

1. Cloudflare → Turnstile → **Add widget**. Hostname: `clicklabprojects.github.io`. Modo *Managed*.
2. Copia la **sitekey** (pública → variable de GitHub `VITE_TURNSTILE_SITEKEY`) y el **secret** (→ `TURNSTILE_SECRET` del `.env`).
3. Para probar el panel/sitio en local con la API de staging agrega también el hostname `localhost` al widget y a `TURNSTILE_HOSTNAMES`.

## 6. Base de datos (externa: Supabase de dev)

La base debe existir y tener los roles. Con un rol con `CREATEROLE`, contra la base de staging (en tu equipo; claves en `psql` interactivo, nunca en la línea de comandos):
```
psql "<URL de administración de la base>" -f db/bootstrap/roles.sql
# luego, ya dentro de psql:  \password ga_migrator   \password ga_app   \password ga_lectura
```
Después: `revoke connect on database <base> from public;` si procede (ver `db/README.md`).

La API en producción exige `sslmode=verify-full`. Con Supabase:
1. Descarga el certificado raíz desde el panel de Supabase > Database settings > SSL certificate (p. ej. `prod-ca-2021.crt`).
2. Guárdalo en el servidor como `/opt/ga/ca/prod-ca-2021.crt` (se monta como `/ca/prod-ca-2021.crt`) y úsalo en `DATABASE_URL`:
   `postgres://ga_app:<clave>@<host>:5432/<base>?sslmode=verify-full&sslrootcert=/ca/prod-ca-2021.crt`.
3. **Con el pooler de Supabase el usuario es `<rol>.<project-ref>`** (p. ej. `ga_app.<project-ref>`), no solo `<rol>`. Usa el pooler en modo *session* (5432)
   o el host directo; el nombre del host debe coincidir con el certificado.
4. **Antes de desplegar, prueba la conexión con `verify-full`** desde tu equipo (la clave por `PGPASSWORD`, no en la URL):
   ```
   read -rs PGPASSWORD && export PGPASSWORD
   psql "host=<host> port=5432 dbname=<base> user=<rol>[.<project-ref>] sslmode=verify-full sslrootcert=$HOME/Descargas/prod-ca-2021.crt" -c 'select 1'
   unset PGPASSWORD
   ```
   Si falla por certificado, no sigas: la API no arrancaría en producción.

**Base `bd-lightsail` (producción)**: es privada. Para llegar a ella hay que emparejar la VPC (`aws lightsail peer-vpc`) y, para migrar o crear roles
desde tu equipo, abrir un túnel SSH a través del servidor (`ssh -p 2222 -N -L 15432:<bd_host>:5432 ubuntu@<ip_servidor>`) y usar `localhost:15432`
(verifica con `sslrootcert` del CA de Lightsail y `sslmode=verify-full`, o `verify-ca` si el nombre no coincide con el túnel; decídelo con el líder).

## 7. Servidor: `/opt/ga/.env` y `/opt/ga/caddy.env`

Espera 2-3 minutos tras el apply (el script de arranque instala Docker y crea `/opt/ga`). Entra:
```
ssh -p 2222 -i ~/.ssh/ga502-staging ubuntu@<ip_servidor>
cat /var/log/ga-arranque.log; test -f /var/lib/ga-arranque-ok && echo LISTO   # debe imprimir LISTO
cd /opt/ga
cp .env.example .env && chmod 600 .env
cp caddy.env.example caddy.env && chmod 600 caddy.env
nano .env                           # API: completa TODO lo marcado con < > (compáralo con: terraform output -raw api_env)
nano caddy.env                      # Caddy: solo ORIGIN_VERIFY (terraform output -raw origin_verify); SITE_ADDRESS ya viene
```
Son dos archivos a propósito: la API no recibe `ORIGIN_VERIFY` y Caddy no recibe secretos de la API. En el `.env` **no uses `$` en contraseñas**
(Compose lo interpola; si hace falta, escríbelo `$$`). Los valores salen de `terraform output` (paso 3), de la access key (paso 4), de Turnstile (paso 5) y de la base (paso 6).
`TRUST_PROXY=172.30.0.0/24` coincide con la red de `docker-compose.yml`; no lo cambies a `true`.
Nunca subas ni pegues este archivo en ningún sitio.

## 8. Migrar la base

Desde tu equipo, en la **raíz del repo** (`npm ci` instala `dbmate`). La URL va en una variable, con el rol `ga_migrator`
(con el pooler de Supabase el usuario es `ga_migrator.<project-ref>`):
```
read -rs MIGRATOR_URL && export MIGRATOR_URL     # pega: postgres://ga_migrator:<clave>@<host>:5432/<base>?sslmode=verify-full&sslrootcert=<ruta-local-al-CA>
infra/servidor/migrar.sh status
infra/servidor/migrar.sh migrate                 # pide confirmación; exige sslmode=verify-full
unset MIGRATOR_URL
```
(En el paso 10 se vuelve a usar la clave del migrador: si ya hiciste `unset`, no repitas esta línea; léela de nuevo con `read -rs`.)
El catálogo de tours (opcional) se carga con `psql ... -f db/datos/catalogo-tours.sql` como indica `db/README.md`.

## 9. Desplegar la API

Desde la raíz del repo:
```
infra/servidor/desplegar.sh <ip_servidor> ~/.ssh/ga502-staging
```
Se niega a correr si `git status --porcelain` no está vacío. Construye `apps/api/Dockerfile` (`--platform linux/amd64`), guarda la imagen vigente del servidor como
`ga-api:anterior`, copia la nueva por `docker save | ssh docker load`, sube `docker-compose.yml` y `Caddyfile`, genera los rangos de CloudFront si faltan,
hace `docker compose up -d` y recarga Caddy si el `Caddyfile` cambió.
Caddy tarda unos segundos en obtener el certificado la primera vez. Logs: `ssh -p 2222 ubuntu@<ip> 'cd /opt/ga && docker compose logs -f --tail=100'`.

## 10. Primer usuario dueño

Primero el usuario en Cognito (desde `infra/entornos/staging`, donde está el estado de Terraform):
```
cd infra/entornos/staging
POOL=$(terraform output -raw COGNITO_USER_POOL_ID)
aws cognito-idp admin-create-user --user-pool-id "$POOL" --username dueno@ejemplo.com \
  --user-attributes Name=email,Value=dueno@ejemplo.com Name=email_verified,Value=true \
  --desired-delivery-mediums EMAIL
aws cognito-idp admin-get-user --user-pool-id "$POOL" --username dueno@ejemplo.com \
  --query "UserAttributes[?Name=='sub'].Value" --output text      # → <sub>
```
Cognito envía una contraseña temporal por correo; en el primer ingreso exige cambiarla y registrar TOTP (MFA obligatorio).
Luego crea su fila en la base como `ga_migrator` (asumiendo el rol dueño; la API decide permisos con esta tabla). Ninguna URL lleva la clave:
la clave va en `PGPASSWORD` (o en `~/.pgpass`, `chmod 600`), leída sin eco:
```
read -rs PGPASSWORD && export PGPASSWORD
psql "host=<host> port=5432 dbname=<base> user=<ga_migrator[.<project-ref>]> sslmode=verify-full sslrootcert=<ruta-local-al-CA>" \
  -c "set role ga_owner; insert into ga.usuarios_panel (cognito_sub, email, rol) values ('<sub>', 'dueno@ejemplo.com', 'dueno');"
unset PGPASSWORD
```
(Si `set role ga_owner` no está permitido en tu base, hazlo con el rol administrador.)

## 11. Variables del repo en GitHub

Repo → Settings → Secrets and variables → Actions → **Variables** (son públicas, no secretos):

| Variable | Valor |
|---|---|
| `VITE_API_URL` | `terraform output -raw VITE_API_URL` (`https://<id>.cloudfront.net`, sin `/api`) |
| `VITE_COGNITO_AUTHORITY` | `terraform output -raw VITE_COGNITO_AUTHORITY` |
| `VITE_COGNITO_CLIENT_ID` | `terraform output -raw VITE_COGNITO_CLIENT_ID` |
| `VITE_COGNITO_DOMAIN` | `terraform output -raw VITE_COGNITO_DOMAIN` |
| `VITE_TURNSTILE_SITEKEY` | sitekey del paso 5 |

Vuelve a correr el workflow de `dev` para que el sitio se construya con ellas.

## 12. Prueba de humo

```
URL=$(terraform output -raw cloudfront_url)
curl -i "$URL/api/v1/salud"                         # 200 {"estado":"ok"}
curl -i "https://<nombre_sslip>/api/v1/salud"       # 403: sin X-Origin-Verify el origen no responde (prueba negativa, directo al origen)
curl -i "https://<nombre_sslip>/api/v1/salud" -H 'X-Origin-Verify: incorrecto'   # 403 también
curl -i -X OPTIONS "$URL/api/v1/salud" -H 'Origin: https://clicklabprojects.github.io' -H 'Access-Control-Request-Method: GET'
```
Un `X-Forwarded-For` falso no debe cambiar la IP que ve la API: manda `curl -H 'X-Forwarded-For: 6.6.6.6' "$URL/api/v1/salud"` y comprueba en
`docker compose logs api` que la IP registrada no es `6.6.6.6`. Firewall: `aws lightsail get-instance-port-states --instance-name <nombre_instancia>`
debe mostrar solo 80 y 443 abiertos al mundo, 22 solo a tu `/32`, y ningún rango IPv6.

Si `salud` da 503: la API no llega a la base (revisa `DATABASE_URL`, el CA y `docker compose logs api`). Si da 502/504: Caddy aún no tiene
certificado o la API no arrancó. Con el panel: ingresa a `https://clicklabprojects.github.io/getaway-adventures-502/admin`, completa MFA y prueba subir una imagen de tour.

## Costo mensual estimado (staging, tráfico bajo, us-east-1, USD)

| Concepto | USD/mes |
|---|---|
| Lightsail 1 GB (incluye IP estática y 2 TB de tráfico) | 7 |
| Snapshots automáticos de Lightsail (7 diarios, 40 GB c/u a ≈ $0.05/GB-mes) | ≈ 1-2 (hasta ≈ 14 si se llenan) |
| S3 (imágenes y estado) + CloudFront (nivel gratuito: 1 TB / 10 M peticiones) | ≈ 0-1 |
| Cognito (hasta 10 000 usuarios activos gratis), Turnstile, sslip.io | 0 |
| Base de datos | 0 (Supabase de dev, plan existente) |
| **Total** | **≈ 8-10** |

Con `crear_bd_lightsail = true` (producción) la base administrada suma ≈ 15. Precios de lista; confírmalos en AWS Pricing Calculator.

## Actualizar y operar

- Nueva versión de la API: `infra/servidor/desplegar.sh <ip> <llave>`.
- Los rangos de CloudFront de Caddy se refrescan solos cada lunes (cron `ga-rangos-cloudfront`); manual: `sudo /usr/local/sbin/ga-actualizar-rangos-cloudfront.sh`.
- Retroceder una versión de la API: `ssh -p 2222 ubuntu@<ip> 'cd /opt/ga && docker tag ga-api:anterior ga-api:actual && docker compose up -d api'`
  (`desplegar.sh` deja la imagen previa como `ga-api:anterior`; solo hay un nivel de retroceso).
- Rotar `ORIGIN_VERIFY`: `terraform apply -replace=module.cdn.random_password.origin_verify`, actualizar `caddy.env` y `docker compose up -d caddy`. Entre ambos pasos la API responde 403.
- Los pools de Cognito tienen `deletion_protection`: para destruirlos hay que desactivarlo antes.

## Destruir staging

1. Vacía el bucket de imágenes (Terraform no borra buckets con objetos): `aws s3 rm s3://<bucket_imagenes> --recursive`.
2. Borra la access key: `aws iam list-access-keys --user-name <usuario>` y `aws iam delete-access-key ...` (si no, falla el borrado del usuario).
3. En `modulos/cognito/main.tf` cambia `deletion_protection = "INACTIVE"` y `terraform apply` (sin esto el destroy falla).
4. `terraform destroy` en `infra/entornos/staging`.
5. Opcional, al final: el bucket de estado (`infra/bootstrap`) tiene `prevent_destroy`; quita esa línea, vacía el bucket (con versiones) y destruye.
