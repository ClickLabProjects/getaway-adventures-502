# OPCIONAL (apagado por defecto en staging; es lo que usará producción):
# PostgreSQL 17 administrada de Lightsail, plan micro, SIN acceso público, con respaldos.
# La contraseña maestra la genera Terraform y queda en el estado cifrado; la API NO la usa
# (usa el rol ga_app creado con db/bootstrap/roles.sql). La maestra solo sirve para crear roles.
terraform {
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "prefijo" {
  type = string
}

variable "zona" {
  type = string
}

variable "bundle_id" {
  description = "micro_2_0 = 1 GB RAM, 2 vCPU, 40 GB, una zona."
  type        = string
  default     = "micro_2_0"
}

variable "nombre_base" {
  type    = string
  default = "ga"
}

resource "random_password" "maestra" {
  length  = 32
  special = false
}

resource "aws_lightsail_database" "this" {
  relational_database_name = "${var.prefijo}-bd"
  availability_zone        = var.zona
  master_database_name     = var.nombre_base
  master_password          = random_password.maestra.result
  master_username          = "ga_admin"
  blueprint_id             = "postgres_17"
  bundle_id                = var.bundle_id

  publicly_accessible          = false
  backup_retention_enabled     = true
  preferred_backup_window      = "08:00-08:30" # UTC (02:00 Guatemala)
  preferred_maintenance_window = "sun:09:00-sun:09:30"
  apply_immediately            = false
  skip_final_snapshot          = false
  final_snapshot_name          = "${var.prefijo}-bd-final"
}

output "host" {
  value = aws_lightsail_database.this.master_endpoint_address
}

output "puerto" {
  value = aws_lightsail_database.this.master_endpoint_port
}

output "base" {
  value = var.nombre_base
}

output "usuario_maestro" {
  value = "ga_admin"
}

output "clave_maestra" {
  value     = random_password.maestra.result
  sensitive = true
}
