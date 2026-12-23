# Servidor Lightsail de 1 GB (Ubuntu 24.04) con Docker + Caddy + API. Sin secretos en user_data.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

variable "prefijo" {
  type = string
}

variable "zona" {
  description = "Zona de disponibilidad de Lightsail, p. ej. us-east-1a."
  type        = string
}

variable "bundle_id" {
  description = "Plan de Lightsail. micro_3_0 = 1 GB RAM, 2 vCPU, 40 GB SSD."
  type        = string
  default     = "micro_3_0"
}

variable "ssh_cidr" {
  description = "CIDR desde el que se permite SSH (22), p. ej. 203.0.113.7/32. No uses 0.0.0.0/0."
  type        = string
  validation {
    condition     = can(cidrhost(var.ssh_cidr, 0)) && !strcontains(var.ssh_cidr, ":") && tonumber(split("/", var.ssh_cidr)[1]) >= 24
    error_message = "ssh_cidr debe ser un CIDR IPv4 válido con prefijo /24 o más estricto (p. ej. 203.0.113.7/32)."
  }
}

variable "clave_publica_ssh" {
  description = "Contenido de la llave PÚBLICA SSH (ssh-rsa ... RSA 4096; ed25519 solo si Lightsail lo acepta). La privada nunca entra a Terraform."
  type        = string
}

resource "aws_lightsail_key_pair" "this" {
  name       = "${var.prefijo}-clave"
  public_key = var.clave_publica_ssh
}

resource "aws_lightsail_static_ip" "this" {
  name = "${var.prefijo}-ip"
}

locals {
  ip_con_guiones = replace(aws_lightsail_static_ip.this.ip_address, ".", "-")
  nombre_sslip   = "${local.ip_con_guiones}.sslip.io"
  dir_servidor   = "${path.module}/../../servidor"

  arranque = templatefile("${path.module}/arranque.sh.tftpl", {
    compose_b64     = base64encode(file("${local.dir_servidor}/docker-compose.yml"))
    caddyfile_b64   = base64encode(file("${local.dir_servidor}/Caddyfile"))
    caddy_env_b64   = base64encode(replace(file("${local.dir_servidor}/caddy.env.example"), "__SITE_ADDRESS__", local.nombre_sslip))
    rangos_b64      = base64encode(file("${local.dir_servidor}/actualizar-rangos-cloudfront.sh"))
    env_example_b64 = base64encode(file("${local.dir_servidor}/.env.example"))
  })
}

resource "aws_lightsail_instance" "this" {
  name              = "${var.prefijo}-api"
  availability_zone = var.zona
  blueprint_id      = "ubuntu_24_04"
  bundle_id         = var.bundle_id
  ip_address_type   = "ipv4" # sin IPv6: el firewall solo gobierna IPv4
  key_pair_name     = aws_lightsail_key_pair.this.name
  # Lightsail antepone su propio script y ejecuta todo con /bin/sh (dash): el script bash se escribe a un
  # archivo y se ejecuta con bash. Heredoc entre comillas: sin expansión.
  user_data = "#!/bin/sh\ncat > /root/ga-arranque.sh <<'GA_ARRANQUE_FIN'\n${local.arranque}\nGA_ARRANQUE_FIN\nbash /root/ga-arranque.sh\n"

  # Copia de seguridad diaria automática (Lightsail conserva las últimas 7).
  add_on {
    type          = "AutoSnapshot"
    snapshot_time = "06:00" # UTC
    status        = "Enabled"
  }

  # Cambiar el user_data no debe recrear el servidor (el script solo corre en el primer arranque).
  lifecycle {
    ignore_changes = [user_data]
  }
}

resource "aws_lightsail_static_ip_attachment" "this" {
  static_ip_name = aws_lightsail_static_ip.this.name
  instance_name  = aws_lightsail_instance.this.name

  # Si la instancia se recrea, Lightsail vuelve al firewall por defecto (22 abierto a todo) y suelta la IP:
  # se recrean también para volver a aplicar las reglas y la IP.
  lifecycle {
    replace_triggered_by = [aws_lightsail_instance.this.id]
  }
}

# OJO: este recurso REEMPLAZA todos los puertos de la instancia; solo se abre lo listado.
resource "aws_lightsail_instance_public_ports" "this" {
  instance_name = aws_lightsail_instance.this.name

  # Si la instancia se recrea, Lightsail vuelve al firewall por defecto (22 abierto a todo) y suelta la IP:
  # se recrean también para volver a aplicar las reglas y la IP.
  lifecycle {
    replace_triggered_by = [aws_lightsail_instance.this.id]
  }

  port_info {
    protocol   = "tcp"
    from_port  = 443
    to_port    = 443
    cidrs      = ["0.0.0.0/0"]
    ipv6_cidrs = []
  }
  port_info {
    protocol   = "tcp"
    from_port  = 80
    to_port    = 80
    cidrs      = ["0.0.0.0/0"] # ACME (Let's Encrypt) y redirección a HTTPS
    ipv6_cidrs = []
  }
  port_info {
    protocol   = "tcp"
    from_port  = 2222
    to_port    = 2222
    cidrs      = [var.ssh_cidr]
    ipv6_cidrs = []
  }
  # SSH del navegador de la consola de Lightsail (solo el servicio de AWS, no internet): acceso de emergencia.
  port_info {
    protocol          = "tcp"
    from_port         = 22
    to_port           = 22
    cidr_list_aliases = ["lightsail-connect"]
    ipv6_cidrs        = []
  }
}

output "nombre_instancia" {
  value = aws_lightsail_instance.this.name
}

output "ip_publica" {
  value = aws_lightsail_static_ip.this.ip_address
}

output "nombre_sslip" {
  description = "Nombre DNS que apunta a la IP; Caddy le saca certificado con Let's Encrypt."
  value       = local.nombre_sslip
}
