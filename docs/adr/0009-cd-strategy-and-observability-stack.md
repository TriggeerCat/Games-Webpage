# ADR-0009: Стратегія деплою (CD) і стек спостережуваності

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** команда Games Webpage
- **Пов'язані вимоги:** NFR-02, NFR-03, NFR-04, NFR-05, NFR-06, NFR-07, NFR-08

## Context

Після ЛР 3–4 є перевірені образи в GHCR (тег = короткий SHA) і підготовлена ВМ staging (libvirt/KVM, Docker, ufw). Потрібно:

1. автоматично доставляти кожну зелену зміну з `main` на staging і перевіряти, що реліз працює;
2. безпечно передавати секрети (SSH-ключ, паролі БД, токени);
3. мати метрики, логи й алерти, щоб виміряти НФВ з ЛР 1 (SLO) і помітити збій раніше за користувачів.

Обмеження: ВМ у NAT-мережі гіпервізора — хмарні runner-и GitHub до неї не дістаються; одна ВМ; нульовий бюджет.

## Considered Options

**Доставка на ВМ**

| Варіант | Оцінка |
|---|---|
| GitHub-hosted runner + SSH | Неможливо: ВМ за NAT, вхідні з'єднання ззовні заблоковано (ADR-0008) |
| GitHub-hosted runner + VPN (Tailscale/WireGuard) | Працює, але потрібен сторонній акаунт і ключ доступу до мережі в секретах |
| Pull-модель (Watchtower на ВМ стежить за реєстром) | Немає пост-деплойної перевірки і відкату під контролем пайплайна; `:latest`-подібні теги |
| **Self-hosted runner на гіпервізорі + Ansible** | Runner ініціює з'єднання до GitHub (вихідні), тож вхідних портів не треба; деплой тим самим Ansible, що й налаштування ВМ |

**Стратегія релізу на одній ВМ:** Recreate (docker compose пересоздає змінені контейнери) з healthchecks і автоматичним відкатом. Blue-Green чи Canary потребують двох наборів контейнерів і балансувальника, що для однієї staging-ВМ зайве.

**Секрети:** лише GitHub Secrets — або **Ansible Vault + мінімум у GitHub Secrets**.

**Логи:** Promtail чи Grafana Alloy. Promtail досяг кінця підтримки 2 березня 2026 р.

**Метрики застосунку:** бібліотека `prom-client` чи власна мінімальна реалізація формату Prometheus.

## Decision

1. **Continuous Deployment у staging.** Job `deploy` у `ci.yml` запускається лише для `push` у `main` після зеленого Quality Gate `CI passed` і викликає reusable workflow `deploy.yml`. Той самий workflow запускається вручну (`workflow_dispatch`) з будь-яким попереднім тегом — це **відкат**. Production (майбутній) — Continuous Delivery з ручним підтвердженням через GitHub Environment `production` з required reviewers.
2. **Runner:** self-hosted runner з мітками `self-hosted, linux, games-staging` на гіпервізорі, під окремим непривілейованим користувачем, у режимі сервісу. Deploy-job ніколи не виконується для pull request.
3. **Деплой — Ansible-роль `app_deploy`:**
   - шаблон `docker-compose.yml` з образами `ghcr.io/triggeercat/games-webpage-{frontend,backend}:<tag>` (без build — Build Once, Deploy Anywhere);
   - `docker login` у GHCR тимчасовим `GITHUB_TOKEN` (`packages: read`) → `docker compose up` з `pull: missing`, `wait: true` → `docker logout`;
   - пост-деплойна перевірка: `GET /api/healthz` через nginx має повернути **200** і `version` = новому тегу;
   - **автоматичний відкат** (`block/rescue`): якщо перевірка не пройшла, розгортається тег з `/opt/games-webpage/config/VERSION`, а job завершується з помилкою;
   - після Ansible пайплайн незалежно перевіряє ззовні ВМ: версію, `GET /` → 200, `/api/readyz` → 200, `/api/metrics` → 404.
4. **Секрети:**

| Секрет | Де зберігається | Як потрапляє на сервер |
|---|---|---|
| Паролі MongoDB, Grafana, токен Telegram | `group_vars/app_servers/vault.yml`, зашифрований **Ansible Vault** (AES-256), комітиться в Git | Ansible розшифровує в пам'яті й записує `config/app.env` (0600), `grafana.env` (0600 root), файл токена (0400, uid 65534); `no_log`, `diff: false` |
| Пароль Ansible Vault | GitHub Environment secret `ANSIBLE_VAULT_PASSWORD` | Тимчасовий файл у `$RUNNER_TEMP` (0600), видаляється в `always` |
| SSH-ключ деплою | GitHub Environment secret `DEPLOY_SSH_KEY` (окрема пара ключів лише для CI) | Тимчасовий файл (0600); публічна частина — `app_host_ci_ssh_public_key` |
| Токен реєстру | Не зберігається: щоразу новий `GITHUB_TOKEN` | stdin `docker login`, `docker logout` після pull |

5. **Стек телеметрії** (окремий compose-проєкт `games-monitoring`, роль `monitoring`):

| Стовп / задача | Компонент | Що дає |
|---|---|---|
| Метрики хоста (USE) | Node Exporter (мережа хоста, порт 9100 дозволено в ufw лише з `172.30.0.0/24`) | CPU, RAM, диск, I/O, мережа, load average |
| Метрики контейнерів | cAdvisor (`ghcr.io/google/cadvisor`) | CPU / RAM / мережа кожного контейнера |
| Метрики застосунку (RED) | `/metrics` backend: `http_requests_total`, `http_request_duration_seconds`, Socket.IO-клієнти, кімнати, події | Rate, Errors, Duration (p50/p95/p99) |
| Доступність ззовні | Blackbox Exporter → `http://<host>/healthz`, `/api/readyz` | SLI доступності «як бачить користувач» |
| Зберігання і правила | Prometheus 3.13 LTS: scrape 15 с, recording rules (SLI), alert rules | Часові ряди 15 днів |
| Логи | Grafana Alloy → Loki (7 днів) + ротація `json-file` 10 МБ × 3 | Пошук по логах усіх контейнерів у Grafana |
| Візуалізація | Grafana: provisioning джерел даних і дашбордів (власний SLO/RED/USE + 1860 + 14282) | Дашборди як код |
| Алертинг | Alertmanager → **Telegram** (`bot_token_file`) | `ServiceDown`, `BackendDown`, `AppContainerMissing`, `HighErrorRate`, `HighLatencyP95`, `HostHighCpu` (> 85 % 2 хв) тощо |

   Веб-інтерфейси (Grafana :3000, Prometheus :9090, Alertmanager :9093) слухають лише `127.0.0.1` ВМ. Доступ — SSH-тунелем, нових портів у файрволі немає.
6. **Метрики застосунку без нових залежностей:** власний модуль `src/metrics` (~200 рядків, покритий тестами) реалізує текстовий формат Prometheus. Мітка `route` — шаблон маршруту (`/room/:code`), а не фактичний шлях, щоб не роздувати кількість часових рядів. `/metrics` не проксується nginx назовні.
7. **Алерти лише на симптоми, що загрожують SLO** (`for` 1–5 хв, групування, inhibit-правила) — проти Alert Fatigue. Цільовий час виявлення повної недоступності ≤ 2 хв (NFR-06): scrape 15 с + `for: 1m` + `group_wait: 10s`.

## Consequences

**Позитивні:**
- Повний цикл DevOps: коміт → CI → образ у GHCR → деплой → перевірка → метрики й алерти → зворотний зв'язок у беклог.
- Відкат — повторний запуск workflow з попереднім SHA, без перезбирання; невдалий реліз відкочується автоматично.
- У Git немає жодного секрету у відкритому вигляді; у GitHub — лише два секрети, обидва на рівні Environment.
- Конфігурація моніторингу — код: її перевіряє CI (`promtool`, `loki -verify-config`, `alloy fmt`).

**Негативні / компроміси:**
- **Self-hosted runner у публічному репозиторії** — ризик: PR з форку може змінити workflow і запустити код на runner-і. Заходи: увімкнути «Require approval for all outside collaborators» для workflows з форків; runner під окремим користувачем без sudo; deploy-job лише для `push` у `main`; бажано — ephemeral-runner або приватний репозиторій.
- Recreate на одній ВМ дає кілька секунд недоступності backend під час деплою; zero-downtime (rolling/blue-green) — для Kubernetes-середовища з ЛР 1.
- cAdvisor запускається `privileged`, Alloy має доступ до `docker.sock` (лише читання) — довірені компоненти з підвищеними правами.
- Стек моніторингу на тій самій ВМ, що й застосунок: якщо ВМ «ляже» повністю, алерт про це не надійде. Для production потрібен зовнішній моніторинг або dead man's switch.
- Власний модуль метрик простіший за `prom-client` (немає GC-, event-loop-метрик). Під час оновлення залежностей його варто замінити бібліотекою.
