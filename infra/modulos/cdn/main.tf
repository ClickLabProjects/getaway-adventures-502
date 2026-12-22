# Una distribución CloudFront:
#   /*      -> S3 de imágenes (OAC, caché larga, cabeceras de seguridad)
#   /api/*  -> servidor Lightsail (HTTPS al nombre sslip.io, sin caché, cabecera secreta X-Origin-Verify)
# Sin WAF en staging (decisión de costo). Producción debe evaluarlo.
terraform {
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "prefijo" {
  type = string
}

variable "bucket_id" {
  type = string
}

variable "bucket_arn" {
  type = string
}

variable "bucket_dominio_regional" {
  type = string
}

variable "dominio_api" {
  description = "Nombre DNS del origen de la API (<ip-con-guiones>.sslip.io). Caddy le emite certificado."
  type        = string
}

# Políticas administradas de AWS (IDs fijos y documentados).
locals {
  cache_optimizada          = "658327ea-f89d-4fab-a63d-7e88639e58f6" # Managed-CachingOptimized
  cache_desactivada         = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # Managed-CachingDisabled
  origen_todo_menos_el_host = "b689b0a8-53d0-40ab-baf2-68738e2966ac" # Managed-AllViewerExceptHostHeader
  id_origen_s3              = "s3-imagenes"
  id_origen_api             = "api-lightsail"
}

# Secreto compartido CloudFront -> Caddy. Vive en el estado de Terraform (cifrado, bucket privado) y en el .env
# del servidor. Para rotarlo: terraform apply -replace=module.cdn.random_password.origin_verify y actualizar el .env.
resource "random_password" "origin_verify" {
  length  = 48
  special = false
}

resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "${var.prefijo}-imagenes-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_response_headers_policy" "imagenes" {
  name = "${var.prefijo}-imagenes-seguridad"
  security_headers_config {
    content_type_options {
      override = true
    }
    content_security_policy {
      content_security_policy = "default-src 'none'"
      override                = true
    }
  }
}

# Respuestas de la API: cabeceras de seguridad (la API también las pone; aquí quedan garantizadas en el borde).
resource "aws_cloudfront_response_headers_policy" "api" {
  name = "${var.prefijo}-api-seguridad"
  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      override                   = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "no-referrer"
      override        = true
    }
    content_security_policy {
      content_security_policy = "default-src 'none'; frame-ancestors 'none'"
      override                = true
    }
  }
}

resource "aws_cloudfront_distribution" "this" {
  enabled         = true
  comment         = "${var.prefijo}: imagenes + API"
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = "PriceClass_100"

  origin {
    origin_id                = local.id_origen_s3
    domain_name              = var.bucket_dominio_regional
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }

  origin {
    origin_id   = local.id_origen_api
    domain_name = var.dominio_api

    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "https-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 30
      origin_keepalive_timeout = 5
    }

    custom_header {
      name  = "X-Origin-Verify"
      value = random_password.origin_verify.result
    }
  }

  default_cache_behavior {
    target_origin_id           = local.id_origen_s3
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = local.cache_optimizada
    response_headers_policy_id = aws_cloudfront_response_headers_policy.imagenes.id
  }

  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = local.id_origen_api
    viewer_protocol_policy     = "https-only"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = local.cache_desactivada
    origin_request_policy_id   = local.origen_todo_menos_el_host
    response_headers_policy_id = aws_cloudfront_response_headers_policy.api.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

# El bucket solo se lee a través de ESTA distribución.
data "aws_iam_policy_document" "bucket" {
  statement {
    sid       = "LecturaSoloCloudFront"
    effect    = "Allow"
    actions   = ["s3:GetObject"]
    resources = ["${var.bucket_arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.this.arn]
    }
  }
  statement {
    sid       = "SoloTLS"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [var.bucket_arn, "${var.bucket_arn}/*"]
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

resource "aws_s3_bucket_policy" "imagenes" {
  bucket = var.bucket_id
  policy = data.aws_iam_policy_document.bucket.json
}

output "dominio" {
  value = aws_cloudfront_distribution.this.domain_name
}

output "url" {
  value = "https://${aws_cloudfront_distribution.this.domain_name}"
}

output "origin_verify" {
  description = "Valor de X-Origin-Verify (sensible; va al .env del servidor como ORIGIN_VERIFY)."
  value       = random_password.origin_verify.result
  sensitive   = true
}
