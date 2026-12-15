# Інфраструктура як код (ЛР 4)

```
infra/
├── terraform/      # Provisioning: мережа, сховище, ВМ, cloud-init (libvirt/KVM)
└── ansible/        # Configuration management: ОС, файрвол, fail2ban, Docker, каталоги
```

Розподіл відповідальності та вибір платформи — `docs/adr/0008-iac-libvirt-terraform-ansible.md`.

## 1. Підготовка гіпервізора (один раз, Ubuntu/Debian)

```bash
sudo apt install -y qemu-kvm libvirt-daemon-system libvirt-clients genisoimage
sudo usermod -aG libvirt,kvm "$USER"     # перелогінитись
virsh -c qemu:///system list --all        # перевірка доступу
kvm-ok                                    # апаратна віртуалізація увімкнена?
# Terraform >= 1.6 і Ansible:
#   https://developer.hashicorp.com/terraform/install
#   pipx install --include-deps ansible  (або: sudo apt install ansible)
ssh-keygen -t ed25519                     # якщо ключа ще немає
```

## 2. Terraform

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # за потреби змінити
terraform init        # завантажує провайдери, створює .terraform.lock.hcl (комітимо)
terraform fmt -check  # стиль
terraform validate    # синтаксис і типи
terraform plan -out=tfplan
terraform apply tfplan
terraform output      # IP-адреса, ssh-команда; інвентар Ansible уже згенеровано
```

## 3. Ansible

```bash
cd infra/ansible
ansible-galaxy collection install -r requirements.yml
ansible app_servers -m ping
ansible-playbook playbooks/site.yml           # перший запуск: changed > 0
ansible-playbook playbooks/site.yml           # другий запуск: changed=0
./scripts/check-idempotency.sh                # те саме автоматично
```

## 4. Знищення

```bash
cd infra/terraform && terraform destroy
```

## Типові проблеми

| Симптом | Причина / рішення |
|---|---|
| `Permission denied` на `.qcow2` при старті ВМ | AppArmor/SELinux. Пул має бути під `/var/lib/libvirt/images/` (за замовчуванням так і є) |
| `mkisofs: executable file not found` | Не встановлено `genisoimage` |
| `wait_for_lease` висить | Немає апаратної віртуалізації або мережа libvirt не стартувала: `virsh net-list --all` |
| Ansible: `Host key verification failed` після перестворення ВМ | `ssh-keygen -R 10.10.10.10` |

## 5. CD і моніторинг (ЛР 5)

`playbooks/deploy.yml` — розгортання застосунку з GHCR (роль `app_deploy`) і стеку спостережуваності (роль `monitoring`).
Налаштування runner-а, секретів і Telegram — `docs/runbooks/cd-and-observability.md`.
