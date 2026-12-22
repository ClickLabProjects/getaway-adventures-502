# Bucket S3 PRIVADO de imágenes de tours + usuario IAM de la API (solo s3:PutObject en tours/*).
# NO se crean access keys aquí: la persona las crea a mano para que no queden en el estado de Terraform.
terraform {
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "prefijo" {
  type = string
}

variable "origenes_cors" {
  description = "Orígenes (https://dominio) desde los que el navegador sube imágenes con POST."
  type        = list(string)
}

resource "random_id" "sufijo" {
  byte_length = 4
}

resource "aws_s3_bucket" "imagenes" {
  bucket = "${var.prefijo}-imagenes-${random_id.sufijo.hex}"
}

resource "aws_s3_bucket_ownership_controls" "imagenes" {
  bucket = aws_s3_bucket.imagenes.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "imagenes" {
  bucket                  = aws_s3_bucket.imagenes.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "imagenes" {
  bucket = aws_s3_bucket.imagenes.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_cors_configuration" "imagenes" {
  bucket = aws_s3_bucket.imagenes.id
  cors_rule {
    allowed_methods = ["POST"]
    allowed_origins = var.origenes_cors
    allowed_headers = ["*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "imagenes" {
  bucket = aws_s3_bucket.imagenes.id
  rule {
    id     = "limpiar-multipart-incompletos"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# Solo HTTPS. (La lectura pública la da CloudFront con OAC; la política de OAC la añade el módulo cdn.)

resource "aws_iam_user" "api" {
  name = "${var.prefijo}-api-imagenes"
  path = "/servicio/"
}

data "aws_iam_policy_document" "api" {
  statement {
    sid       = "SubirImagenesDeTours"
    effect    = "Allow"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.imagenes.arn}/tours/*"]
  }
}

resource "aws_iam_user_policy" "api" {
  name   = "subir-imagenes-tours"
  user   = aws_iam_user.api.name
  policy = data.aws_iam_policy_document.api.json
}

output "bucket" {
  value = aws_s3_bucket.imagenes.id
  # La política del bucket (módulo cdn) debe crearse después del bloqueo de acceso público y el control de propiedad.
  depends_on = [
    aws_s3_bucket_public_access_block.imagenes,
    aws_s3_bucket_ownership_controls.imagenes,
  ]
}

output "bucket_arn" {
  value = aws_s3_bucket.imagenes.arn
}

output "bucket_dominio_regional" {
  value = aws_s3_bucket.imagenes.bucket_regional_domain_name
}

output "usuario_api" {
  value = aws_iam_user.api.name
}
