locals {
  name     = "${var.project_name}-${var.environment}"
  hostname = "${local.name}-app-01"
  prefix   = split("/", var.network_cidr)[1]

  ssh_public_key = trimspace(file(pathexpand(var.ssh_public_key_path)))
}

# ---------------------------------------------------------------
# Сховище (storage pool) і диски
# ---------------------------------------------------------------
resource "libvirt_pool" "this" {
  name = local.name
  type = "dir"

  target {
    path = var.pool_path
  }
}

# Базовий незмінний образ ОС (завантажується один раз)
resource "libvirt_volume" "base" {
  name   = "ubuntu-24.04-base.qcow2"
  pool   = libvirt_pool.this.name
  source = var.base_image_url
  format = "qcow2"
}

# Диск ВМ — copy-on-write поверх базового образу
resource "libvirt_volume" "app_disk" {
  name           = "${local.hostname}.qcow2"
  pool           = libvirt_pool.this.name
  base_volume_id = libvirt_volume.base.id
  format         = "qcow2"
  size           = var.vm_disk_size_gb * 1024 * 1024 * 1024
}

# ---------------------------------------------------------------
# Мережа: ізольована NAT-мережа (аналог VPC + приватної підмережі).
# Вихід в інтернет — через NAT гіпервізора; вхідні з'єднання ззовні хоста
# до ВМ неможливі. Доступ є лише з самого гіпервізора.
# ---------------------------------------------------------------
resource "libvirt_network" "this" {
  name      = "${local.name}-net"
  mode      = "nat"
  domain    = "${local.name}.local"
  addresses = [var.network_cidr]
  autostart = true

  dhcp {
    enabled = true
  }

  dns {
    enabled    = true
    local_only = true
  }

  lifecycle {
    precondition {
      condition     = cidrhost("${var.vm_ip}/${local.prefix}", 0) == cidrhost(var.network_cidr, 0)
      error_message = "vm_ip (${var.vm_ip}) не належить мережі ${var.network_cidr}."
    }
  }
}

# ---------------------------------------------------------------
# Cloud-init: користувач, SSH-ключ, базовий файрвол з першої секунди роботи
# ---------------------------------------------------------------
resource "libvirt_cloudinit_disk" "app" {
  name = "${local.hostname}-cloudinit.iso"
  pool = libvirt_pool.this.name

  user_data = templatefile("${path.module}/templates/cloud-init.yaml.tftpl", {
    hostname       = local.hostname
    admin_user     = var.admin_user
    ssh_public_key = local.ssh_public_key
    ssh_port       = var.ssh_port
  })
}

# ---------------------------------------------------------------
# Віртуальна машина застосунку
# ---------------------------------------------------------------
resource "libvirt_domain" "app" {
  name      = local.hostname
  vcpu      = var.vm_vcpu
  memory    = var.vm_memory_mb
  autostart = true
  cloudinit = libvirt_cloudinit_disk.app.id

  cpu {
    mode = "host-passthrough"
  }

  network_interface {
    network_id     = libvirt_network.this.id
    hostname       = local.hostname
    addresses      = [var.vm_ip] # DHCP-резервація -> стабільна адреса
    wait_for_lease = true
  }

  disk {
    volume_id = libvirt_volume.app_disk.id
  }

  # Серійна консоль: virsh console <name> для аварійного доступу
  console {
    type        = "pty"
    target_type = "serial"
    target_port = "0"
  }
}

# ---------------------------------------------------------------
# Інвентар Ansible генерується з фактичних даних ресурсів
# ---------------------------------------------------------------
resource "local_file" "ansible_inventory" {
  filename        = "${path.module}/${var.ansible_inventory_path}"
  file_permission = "0644"

  content = templatefile("${path.module}/templates/hosts.yml.tftpl", {
    hostname          = local.hostname
    ip                = libvirt_domain.app.network_interface[0].addresses[0]
    admin_user        = var.admin_user
    ssh_port          = var.ssh_port
    allowed_tcp_ports = var.allowed_tcp_ports
    environment       = var.environment
  })
}
