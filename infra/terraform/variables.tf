# ---------------------------------------------------------------
# Підключення до гіпервізора
# ---------------------------------------------------------------
variable "libvirt_uri" {
  description = "URI підключення до libvirt (локальний KVM або віддалений через SSH: qemu+ssh://user@host/system)"
  type        = string
  default     = "qemu:///system"
}

# ---------------------------------------------------------------
# Ідентифікація ресурсів
# ---------------------------------------------------------------
variable "project_name" {
  description = "Префікс імен усіх ресурсів"
  type        = string
  default     = "games"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,20}$", var.project_name))
    error_message = "project_name: малі латинські літери, цифри та дефіс, 2–21 символ."
  }
}

variable "environment" {
  description = "Назва середовища (dev, staging)"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["dev", "staging"], var.environment)
    error_message = "environment має бути dev або staging."
  }
}

# ---------------------------------------------------------------
# Сховище і образ ОС
# ---------------------------------------------------------------
variable "pool_path" {
  description = "Каталог storage pool на гіпервізорі (під /var/lib/libvirt/images — дозволено AppArmor)"
  type        = string
  default     = "/var/lib/libvirt/images/games"
}

variable "base_image_url" {
  description = "Cloud-образ Ubuntu Server 24.04 LTS (qcow2) — URL або локальний шлях"
  type        = string
  default     = "https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img"
}

# ---------------------------------------------------------------
# Мережа (аналог VPC + підмережі)
# ---------------------------------------------------------------
variable "network_cidr" {
  description = "Адресний простір ізольованої NAT-мережі"
  type        = string
  default     = "10.10.10.0/24"

  validation {
    condition     = can(cidrnetmask(var.network_cidr))
    error_message = "network_cidr має бути коректним IPv4 CIDR, наприклад 10.10.10.0/24."
  }
}

variable "vm_ip" {
  description = "Фіксована IP-адреса ВМ у мережі (DHCP-резервація)"
  type        = string
  default     = "10.10.10.10"

  validation {
    condition     = can(regex("^((25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])\\.){3}(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])$", var.vm_ip))
    error_message = "vm_ip має бути IPv4-адресою."
  }
}

# ---------------------------------------------------------------
# Віртуальна машина
# ---------------------------------------------------------------
variable "vm_vcpu" {
  description = "Кількість vCPU"
  type        = number
  default     = 2

  validation {
    condition     = var.vm_vcpu >= 1 && var.vm_vcpu <= 8
    error_message = "vm_vcpu: від 1 до 8."
  }
}

variable "vm_memory_mb" {
  description = "Оперативна пам'ять, МБ (MongoDB + backend + nginx потребують щонайменше 2 ГБ)"
  type        = number
  default     = 2048

  validation {
    condition     = var.vm_memory_mb >= 1024
    error_message = "vm_memory_mb: щонайменше 1024."
  }
}

variable "vm_disk_size_gb" {
  description = "Розмір системного диска, ГБ"
  type        = number
  default     = 20

  validation {
    condition     = var.vm_disk_size_gb >= 10
    error_message = "vm_disk_size_gb: щонайменше 10."
  }
}

# ---------------------------------------------------------------
# Доступ і периметр безпеки
# ---------------------------------------------------------------
variable "admin_user" {
  description = "Робочий користувач ВМ (вхід лише за SSH-ключем, sudo)"
  type        = string
  default     = "deploy"
}

variable "ssh_public_key_path" {
  description = "Шлях до публічного SSH-ключа, який буде додано на ВМ"
  type        = string
  default     = "~/.ssh/id_ed25519.pub"
}

variable "ssh_port" {
  description = "Порт SSH (у ufw — з rate limit)"
  type        = number
  default     = 22
}

variable "allowed_tcp_ports" {
  description = "Вхідні TCP-порти, відкриті у файрволі ВМ, окрім SSH (веб-трафік). Порти БД і внутрішніх сервісів сюди не додаються."
  type        = list(number)
  default     = [80, 443]

  validation {
    condition     = alltrue([for p in var.allowed_tcp_ports : !contains([27017, 12250, 2375, 2376], p)])
    error_message = "Порти MongoDB (27017), backend (12250) і Docker API (2375/2376) не можна відкривати назовні."
  }
}

variable "ansible_inventory_path" {
  description = "Куди згенерувати інвентар Ansible"
  type        = string
  default     = "../ansible/inventory/hosts.yml"
}
