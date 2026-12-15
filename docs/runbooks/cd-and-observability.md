# Runbook: CD і спостережуваність (ЛР 5)

## Одноразове налаштування

### 1. Telegram-бот для алертів
1. У Telegram написати `@BotFather` → `/newbot` → отримати **токен** бота.
2. Додати бота в групу (або написати йому в особисті) і надіслати будь-яке повідомлення.
3. Отримати `chat_id`: `curl -s "https://api.telegram.org/bot<TOKEN>/getUpdates" | jq '.result[].message.chat.id'`.

### 2. Секрети в Ansible Vault
```bash
cd infra/ansible
ansible-vault create group_vars/app_servers/vault.yml   # ключі — як у vault.example.yml
git add group_vars/app_servers/vault.yml                 # зашифрований файл комітиться
```

### 3. SSH-ключ лише для CI
```bash
ssh-keygen -t ed25519 -f ci_deploy_key -C "github-actions-deploy" -N ""
# вміст ci_deploy_key.pub -> app_host_ci_ssh_public_key у group_vars/app_servers/vars.yml
ansible-playbook playbooks/site.yml --tags app      # додає ключ у authorized_keys
```

### 4. GitHub Environment `staging`
*Settings → Environments → New environment → `staging`*

| Тип | Ім'я | Значення |
|---|---|---|
| Secret | `DEPLOY_SSH_KEY` | вміст `ci_deploy_key` (приватний), потім файл видалити |
| Secret | `ANSIBLE_VAULT_PASSWORD` | пароль vault |
| Variable | `STAGING_HOST` | `10.10.10.10` |
| Variable | `STAGING_URL` | `http://10.10.10.10` |

*Settings → Actions → General → Fork pull request workflows*: **Require approval for all outside collaborators**.

### 5. Self-hosted runner на гіпервізорі
```bash
sudo useradd -m -s /bin/bash gh-runner              # без sudo і без групи libvirt
sudo -iu gh-runner
# Команди download + config — зі сторінки Settings → Actions → Runners → New self-hosted runner (Linux x64)
./config.sh --url https://github.com/TriggeerCat/Games-Webpage --token <TOKEN> \
            --name kvm-host --labels games-staging --unattended
exit
cd /home/gh-runner/actions-runner && sudo ./svc.sh install gh-runner && sudo ./svc.sh start
sudo apt install -y ansible jq curl                   # інструменти для deploy-job
```
Перевірка: runner має статус **Idle** на сторінці Runners; `sudo -iu gh-runner curl -s http://10.10.10.10/healthz` → `ok`.

## Щоденна робота

| Дія | Як |
|---|---|
| Деплой | Merge PR у `main` → CI → job **Deploy (staging)** |
| Відкат | *Actions → Deploy → Run workflow* → тег попередньої версії (є в *Packages* або в історії деплоїв Environment) |
| Ручний деплой з гіпервізора | `ansible-playbook playbooks/deploy.yml -e app_deploy_image_tag=<sha> --ask-vault-pass` |
| Поточна версія | `curl -s http://10.10.10.10/api/healthz` або `cat /opt/games-webpage/config/VERSION` |
| Grafana / Prometheus / Alertmanager | `ssh -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 -L 9093:127.0.0.1:9093 deploy@10.10.10.10` → http://localhost:3000 |
| Логи | Grafana → Explore → Loki → `{project="games-webpage", service="backend"}` |

## Верифікація НФВ

```bash
# Навантаження (NFR-01/02/03): ~6 хв, до 100 віртуальних користувачів
docker run --rm -i --network host -e BASE_URL=http://10.10.10.10 grafana/k6:latest run - < loadtest/k6-api.js

# Збої (NFR-04, NFR-06)
./scripts/chaos-test.sh crash     # SIGKILL node -> автоперезапуск, вимірюється час відновлення
./scripts/chaos-test.sh outage    # backend зупинено на 3 хв -> алерт у Telegram, вимірюється час виявлення
```
