# Entorno STAGING de la API en AWS (us-east-1). Lo aplica una persona con sus credenciales; ver infra/README.md.
terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # Configuración parcial: bucket y región van en backend.hcl (ver backend.hcl.example).
  backend "s3" {
    key          = "staging/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Proyecto = "getaway-adventures-502", Entorno = var.entorno, Gestion = "terraform" }
  }
}

locals {
  prefijo = "ga502-${var.entorno}"
  # Solo https: la API en producción rechaza orígenes http (no se permite localhost).
  origenes_web = [var.origen_web]
}

module "servidor" {
  source = "../../modulos/servidor-api"

  prefijo           = local.prefijo
  zona              = var.zona_lightsail
  ssh_cidr          = var.ssh_cidr
  clave_publica_ssh = var.clave_publica_ssh
}

module "imagenes" {
  source = "../../modulos/imagenes"

  prefijo       = local.prefijo
  origenes_cors = local.origenes_web
}

module "cdn" {
  source = "../../modulos/cdn"

  prefijo                 = local.prefijo
  bucket_id               = module.imagenes.bucket
  bucket_arn              = module.imagenes.bucket_arn
  bucket_dominio_regional = module.imagenes.bucket_dominio_regional
  dominio_api             = module.servidor.nombre_sslip
}

module "cognito" {
  source = "../../modulos/cognito"

  prefijo         = local.prefijo
  prefijo_dominio = var.prefijo_dominio_cognito
  region          = var.region
  callback_urls = [
    "${var.origen_web}${var.base_web}admin/callback",
  ]
  logout_urls = [
    "${var.origen_web}${var.base_web}",
  ]
}

# Base de datos administrada de Lightsail: apagada en staging (se usa Supabase de dev); producción la enciende.
module "bd" {
  count  = var.crear_bd_lightsail ? 1 : 0
  source = "../../modulos/bd-lightsail"

  prefijo = local.prefijo
  zona    = var.zona_lightsail
}
