# Bootstrap: bucket S3 que guarda el estado de Terraform de los demás entornos.
# Se aplica UNA sola vez, con estado LOCAL (terraform.tfstate en esta carpeta; no se sube al repo).
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Proyecto = "getaway-adventures-502", Gestion = "terraform-bootstrap" }
  }
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "nombre_bucket" {
  description = "Nombre GLOBALMENTE único del bucket de estado (p. ej. ga502-tfstate-<sufijo-aleatorio>)."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$", var.nombre_bucket))
    error_message = "Solo minúsculas, números y guiones (3 a 63 caracteres), sin guion al inicio ni al final."
  }
}

resource "aws_s3_bucket" "estado" {
  bucket = var.nombre_bucket

  # El estado contiene secretos (origin verify, contraseña de la BD): no se borra por accidente.
  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "estado" {
  bucket = aws_s3_bucket.estado.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "estado" {
  bucket = aws_s3_bucket.estado.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "estado" {
  bucket                  = aws_s3_bucket.estado.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "estado" {
  bucket = aws_s3_bucket.estado.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# Solo HTTPS.
data "aws_iam_policy_document" "solo_tls" {
  statement {
    sid       = "SoloTLS"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.estado.arn, "${aws_s3_bucket.estado.arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "estado" {
  bucket     = aws_s3_bucket.estado.id
  policy     = data.aws_iam_policy_document.solo_tls.json
  depends_on = [aws_s3_bucket_public_access_block.estado]
}

# Versiones viejas del estado: se conservan 90 días.
resource "aws_s3_bucket_lifecycle_configuration" "estado" {
  bucket = aws_s3_bucket.estado.id
  rule {
    id     = "versiones-antiguas"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 90
    }
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

output "bucket_estado" {
  value = aws_s3_bucket.estado.id
}

output "region" {
  value = var.region
}
