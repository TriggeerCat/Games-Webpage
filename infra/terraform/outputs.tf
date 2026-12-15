output "vm_name" {
  description = "Ім'я віртуальної машини в libvirt"
  value       = libvirt_domain.app.name
}

output "vm_ip" {
  description = "IP-адреса ВМ (використовується в інвентарі Ansible)"
  value       = libvirt_domain.app.network_interface[0].addresses[0]
}

output "ssh_command" {
  description = "Команда для підключення до ВМ"
  value       = "ssh ${var.admin_user}@${libvirt_domain.app.network_interface[0].addresses[0]}"
}

output "app_url" {
  description = "Адреса застосунку після розгортання (ЛР 5)"
  value       = "http://${libvirt_domain.app.network_interface[0].addresses[0]}"
}

output "network" {
  description = "Параметри ізольованої мережі"
  value = {
    name = libvirt_network.this.name
    cidr = var.network_cidr
  }
}

output "open_ports" {
  description = "Вхідні порти, дозволені файрволом ВМ"
  value       = concat([var.ssh_port], var.allowed_tcp_ports)
}

output "ansible_inventory" {
  description = "Згенерований інвентар Ansible"
  value       = abspath(local_file.ansible_inventory.filename)
}
