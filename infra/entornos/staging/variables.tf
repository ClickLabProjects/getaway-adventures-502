variable "region" {
  type    = string
  default = "us-east-1"
}

variable "entorno" {
  type    = string
  default = "staging"
}

variable "zona_lightsail" {
  type    = string
  default = "us-east-1a"
}

variable "ssh_cidr" {
  description = "Tu IP pública en CIDR (p. ej. 203.0.113.7/32). Único origen permitido para SSH."
  type        = string
}

variable "clave_publica_ssh" {
  description = "Llave PÚBLICA SSH (contenido de ~/.ssh/<llave>.pub)."
  type        = string
}

variable "origen_web" {
  description = "Origen del sitio de staging (sin ruta ni / final)."
  type        = string
  default     = "https://clicklabprojects.github.io"
}

variable "base_web" {
  description = "Ruta base del sitio dentro del origen: empieza y termina con /."
  type        = string
  default     = "/getaway-adventures-502/"
}

variable "prefijo_dominio_cognito" {
  description = "Prefijo único del dominio de Hosted UI de Cognito (minúsculas, números y guiones)."
  type        = string
}

variable "crear_bd_lightsail" {
  description = "true = crea PostgreSQL administrada de Lightsail (producción). false = base externa (Supabase de dev)."
  type        = bool
  default     = false
}
