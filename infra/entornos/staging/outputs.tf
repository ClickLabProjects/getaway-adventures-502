output "cloudfront_url" {
  description = "Origen público de la API y de las imágenes. = VITE_API_URL."
  value       = module.cdn.url
}

output "ip_servidor" {
  value = module.servidor.ip_publica
}

output "nombre_sslip" {
  description = "Va como SITE_ADDRESS en /opt/ga/.env (ya viene precargado en /opt/ga/.env.example)."
  value       = module.servidor.nombre_sslip
}

output "nombre_instancia" {
  value = module.servidor.nombre_instancia
}

output "bucket_imagenes" {
  value = module.imagenes.bucket
}

output "usuario_iam_imagenes" {
  description = "Crea su access key a mano (ver README)."
  value       = module.imagenes.usuario_api
}

output "origin_verify" {
  description = "ORIGIN_VERIFY del .env del servidor. Léelo con: terraform output -raw origin_verify"
  value       = module.cdn.origin_verify
  sensitive   = true
}

# --- Variables para el .env de la API ---
output "api_env" {
  description = "Contenido base del /opt/ga/.env de la API (sin secretos; los < > los completas a mano). No incluye SITE_ADDRESS ni ORIGIN_VERIFY: esos van en caddy.env."
  value = join("\n", [
    "NODE_ENV=production",
    "PORT=3100",
    "TRUST_PROXY=172.30.0.0/24",
    "DATABASE_URL=<ver paso 6 del README>",
    "AUTH_MODO=cognito",
    "COGNITO_REGION=${var.region}",
    "COGNITO_USER_POOL_ID=${module.cognito.user_pool_id}",
    "COGNITO_CLIENT_ID=${module.cognito.client_id}",
    "TURNSTILE_SECRET=<secret-del-widget>",
    "TURNSTILE_HOSTNAMES=${replace(var.origen_web, "https://", "")}",
    "S3_BUCKET_IMAGENES=${module.imagenes.bucket}",
    "S3_REGION=${var.region}",
    "IMAGENES_URL_BASE=${module.cdn.url}",
    "IMAGENES_HOSTS_PERMITIDOS=${module.cdn.dominio}",
    "AWS_ACCESS_KEY_ID=<access-key-id>",
    "AWS_SECRET_ACCESS_KEY=<secret-access-key>",
    "CORS_ORIGENES=${var.origen_web}",
  ])
}

output "COGNITO_USER_POOL_ID" {
  value = module.cognito.user_pool_id
}

output "COGNITO_CLIENT_ID" {
  value = module.cognito.client_id
}

output "COGNITO_REGION" {
  value = var.region
}

output "IMAGENES_URL_BASE" {
  value = module.cdn.url
}

output "IMAGENES_HOSTS_PERMITIDOS" {
  value = module.cdn.dominio
}

# --- Variables del repo GitHub para el workflow (Settings > Variables) ---
output "VITE_API_URL" {
  value = module.cdn.url
}

output "VITE_COGNITO_AUTHORITY" {
  value = module.cognito.authority
}

output "VITE_COGNITO_CLIENT_ID" {
  value = module.cognito.client_id
}

output "VITE_COGNITO_DOMAIN" {
  value = module.cognito.dominio_hosted_ui
}

# --- Solo si crear_bd_lightsail = true ---
output "bd_host" {
  value = one(module.bd[*].host)
}

output "bd_clave_maestra" {
  description = "Solo para crear los roles (roles.sql). Nunca para la API."
  value       = one(module.bd[*].clave_maestra)
  sensitive   = true
}
