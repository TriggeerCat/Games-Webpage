# Лабораторна робота 1. Аналіз, вимоги, життєвий цикл та архітектурне бачення

**Проєкт:** Games Webpage — вебплатформа для спільних онлайн-ігор у кімнатах
**Репозиторій:** https://github.com/TriggeerCat/Games-Webpage
**Виконав:** Карпець Денис, група СПм-51

Структура документації в репозиторії (Architecture as Code):

```
docs/
├── README.md                      ← цей звіт (вимоги, життєвий цикл, діаграми Mermaid)
├── architecture/
│   └── workspace.dsl              ← модель C4 у Structurizr DSL (Context, Container, Deployment)
├── diagrams/                      ← PNG-рендери діаграм Mermaid (для друкованого звіту)
└── adr/
    ├── 0000-use-markdown-adr.md   ← рішення вести ADR у форматі MADR
    ├── 0001-tech-stack.md         ← вибір технологічного стеку (TypeScript, React, Express, Socket.IO)
    ├── 0002-mongodb-database.md   ← вибір MongoDB як основної БД
    ├── 0003-redis-for-realtime-scaling.md  ← Redis для стану ігор і горизонтального масштабування (Proposed)
    ├── 0004-container-base-images.md       ← базові Docker-образи: alpine / nginx-unprivileged (ЛР 2)
    ├── 0005-network-isolation-single-entrypoint.md ← ізоляція мереж, nginx як єдина точка входу (ЛР 2)
    ├── 0006-ci-platform-versioning-quality-gates.md ← GitHub Actions, теги образів, Quality Gates (ЛР 3)
    ├── 0007-branching-github-flow.md ← GitHub Flow і захист гілки main (ЛР 3)
    ├── 0008-iac-libvirt-terraform-ansible.md ← libvirt/KVM, стан Terraform, Terraform ↔ Ansible (ЛР 4)
    └── 0009-cd-strategy-and-observability-stack.md ← CD, секрети, Prometheus/Grafana/Loki/Alertmanager (ЛР 5)
```

---

## 1. Бізнес-ідея та функціональні вимоги

### 1.1. Бізнес-ідея

**Games Webpage** — це браузерна платформа для «party games»: невеликих ігор, у які компанія друзів грає разом онлайн, без установки застосунків і без реєстрації.

Сценарій використання простий:
1. Користувач вводить нікнейм і одразу стає гравцем (без пароля та e-mail).
2. Він створює кімнату й отримує 6-символьний код (наприклад, `K3F9QZ`).
3. Друзі вводять цей код і потрапляють у лобі кімнати (до 8 гравців).
4. Хост кімнати обирає гру й запускає її. Усі гравці бачать зміни в реальному часі.

Зараз на платформі є дві гри:
- **Хрестики-нулики** — класична гра для 2 гравців.
- **«Ну дуже гучні бібліотекарі»** — командна гра на ерудицію (команди G і W): гравці відкривають картки категорії та літери й за 60 секунд мають назвати слово з цієї категорії на цю літеру.

**Цінність для користувача:** швидкий старт (менше хвилини від відкриття сайту до гри), гра з друзями на відстані (дзвінок у Discord плюс гра в браузері), україномовний контент.

**Цінність для розвитку продукту:** платформа задумана як каталог ігор. Кожна нова гра — це окремий модуль (стан гри + обробник Socket.IO + сторінка), що добре лягає на ітеративну розробку й безперервну доставку.

**Цільова аудиторія:** студенти та компанії друзів 16–30 років, які проводять час онлайн; україномовні користувачі.

### 1.2. Ролі

| Роль | Опис |
|---|---|
| **Гість** | Відвідувач без профілю гравця |
| **Гравець** | Має нікнейм (ідентифікується cookie `playerId`), може створювати кімнати та приєднуватися до них |
| **Хост кімнати** | Гравець, який створив кімнату або отримав права хоста. Керує складом кімнати та вибором гри |
| **Оператор (DevOps)** | Розгортає систему, стежить за її станом і реагує на інциденти |

### 1.3. Функціональні вимоги (User Stories)

Статус: ✅ — реалізовано в репозиторії, 🔄 — заплановано (беклог).

| ID | User Story | Критерії приймання | Статус |
|---|---|---|---|
| US-01 | Як **гість**, я хочу ввести нікнейм і стати гравцем без реєстрації, щоб швидко почати гру | Нікнейм 2–20 символів; після створення встановлюється httpOnly-cookie на 30 днів | ✅ |
| US-02 | Як **гравець**, я хочу змінити свій нікнейм, щоб інші мене впізнавали | Валідація як у US-01; зміна видна в кімнаті | ✅ |
| US-03 | Як **гравець**, я хочу створити кімнату із заданою кількістю місць, щоб запросити друзів | 1–8 місць; генерується унікальний 6-символьний код; творець стає хостом | ✅ |
| US-04 | Як **гравець**, я хочу приєднатися до кімнати за кодом, щоб грати з друзями | Невідомий код → помилка; усі учасники одразу бачать нового гравця | ✅ |
| US-05 | Як **хост**, я хочу вигнати гравця з кімнати, щоб керувати складом учасників | Тільки хост; вигнаний гравець отримує подію `kicked-out` | ✅ |
| US-06 | Як **хост**, я хочу передати права хоста іншому гравцю | Тільки хост; якщо хост виходить, права автоматично переходять випадковому учаснику | ✅ |
| US-07 | Як **хост**, я хочу обрати гру й запустити її, щоб усі гравці перейшли на екран гри | Гра доступна, якщо кількість гравців відповідає її обмеженням (min/max); подія `start-moving` для всіх | ✅ |
| US-08 | Як **гравець**, я хочу грати в хрестики-нулики в реальному часі | Хід тільки свого знака й тільки у свою чергу; визначення переможця; затримка відображення ходу < 200 мс | ✅ |
| US-09 | Як **гравець**, я хочу грати в «Ну дуже гучні бібліотекарі» командами | Раунд 60 с; випадкові картки категорії й літери; підрахунок очок команд | ✅ |
| US-10 | Як **гравець**, я хочу повернутися в гру після перезавантаження сторінки чи короткого обриву зв'язку, щоб не втратити прогрес | Стан гри зберігається щонайменше 60 с після відключення | 🔄 |
| US-11 | Як **гравець**, я хочу бачити список публічних кімнат, щоб знайти компанію для гри | Список оновлюється в реальному часі; приватні кімнати не відображаються | 🔄 |
| US-12 | Як **гравець**, я хочу переглядати історію своїх ігор і статистику перемог | Історія за останні 30 днів | 🔄 |
| US-13 | Як **оператор**, я хочу бачити кількість активних кімнат, з'єднань і помилок на дашборді, щоб вчасно реагувати на проблеми | Метрики доступні в Prometheus/Grafana; є алерти на недоступність | 🔄 |

---

## 2. Нефункціональні вимоги (НФВ)

НФВ сформульовано так, щоб їх можна було виміряти. Остання колонка показує, яке рішення в DevOps чи інфраструктурі з кожної вимоги випливає.

| ID | Атрибут якості | Вимога (метрика) | Що це означає для DevOps та інфраструктури |
|---|---|---|---|
| NFR-01 | **Масштабованість** | Система витримує 500 одночасних кімнат / 3 000 WebSocket-з'єднань; додавання екземпляра backend збільшує ємність майже лінійно | Backend без власного стану (stateless): стан ігор і pub/sub між екземплярами виносяться в Redis (ADR-0003); балансувальник зі sticky sessions для Socket.IO; Kubernetes HPA за CPU та кількістю з'єднань |
| NFR-02 | **Продуктивність** | p95 затримки доставки ігрової події (від `emit` до отримання іншими гравцями) < 200 мс; p95 REST API < 300 мс | Метрики латентності в Prometheus; навантажувальні тести (k6 / Artillery) у CI-пайплайні перед релізом |
| NFR-03 | **Доступність** | 99,5 % на місяць (≈ 3,6 год простою); оновлення без простою | Щонайменше 2 репліки backend у різних зонах доступності; MongoDB replica set із 3 вузлів; rolling update та readiness probe (`/readyz`) |
| NFR-04 | **Відмовостійкість** | Падіння одного екземпляра backend не завершує ігри в інших кімнатах; клієнт автоматично перепідключається за ≤ 5 с | Автоматичне перепідключення Socket.IO; стан ігор у Redis; liveness probe і автоматичний перезапуск подів |
| NFR-05 | **Безпека** | Тільки HTTPS/WSS (TLS 1.2+); cookie `httpOnly`, `secure`, `sameSite`; валідація всіх вхідних даних (zod); дії хоста перевіряються на сервері; rate limit 100 запитів/хв з одного IP; 0 критичних вразливостей у залежностях на момент релізу | TLS-термінація на Ingress (cert-manager + Let's Encrypt); секрети (`MONGO_URI`) тільки через Kubernetes Secrets / GitHub Secrets; `npm audit`, Dependabot, Trivy-сканування образів і CodeQL у CI |
| NFR-06 | **Observability** | Структуровані JSON-логи з `roomCode` і `playerId`; метрики: активні з'єднання, кімнати, ігри, помилки, латентність; алерт про недоступність ≤ 2 хв | `prom-client` + endpoint `/metrics`; Prometheus + Grafana; логи → Loki; health-endpoints `/healthz`, `/readyz`; Alertmanager → Telegram |
| NFR-07 | **Розгортуваність** | Пайплайн CI (lint + typecheck + тести + збирання) ≤ 10 хв; розгортання на staging автоматично після злиття в `master`; повернення до попередньої версії ≤ 5 хв | GitHub Actions; Docker-образи з тегом за SHA коміту; GitOps / Helm rollback |
| NFR-08 | **Відновлюваність** | RPO ≤ 24 год, RTO ≤ 1 год для даних гравців і кімнат | Щоденні бекапи MongoDB (Atlas snapshots / `mongodump` у S3); відпрацьована інструкція відновлення (runbook) |
| NFR-09 | **Супроводжуваність** | Покриття тестами ігрової логіки ≥ 70 %; ESLint і Prettier без помилок; вся конфігурація задається через змінні середовища (12-Factor) | Quality gate у CI; Vitest; валідація env через zod (уже є в `env.ts`) |
| NFR-10 | **Портативність** | Система запускається однією командою локально й однаково в усіх середовищах | Dockerfile для frontend і backend; `docker-compose.yml` для розробки; Helm-чарт для staging і production |

### 2.1. Технічний борг, виявлений під час аналізу коду (і пов'язані НФВ)

Аналіз репозиторію показав, де поточна реалізація ще не відповідає НФВ. Ці пункти потрапляють у беклог як технічні задачі:

| Проблема в коді | Порушує | Задача в беклозі |
|---|---|---|
| Стан ігор зберігається в `Map` у пам'яті процесу (`tic-tac-toe.handler.ts`, `very-loud-librarians.handler.ts`) | NFR-01, NFR-03, NFR-04 | Винести стан у Redis, підключити `@socket.io/redis-adapter` (ADR-0003) |
| `setTimeout` на 60 с для кінця раунду в пам'яті процесу | NFR-04 | Зберігати час завершення раунду в Redis (TTL) |
| `playerId` (ObjectId MongoDB) одночасно є ідентифікатором і «токеном» автентифікації | NFR-05 | Підписані cookie або сесії (бібліотека `better-auth` уже є в залежностях) |
| `DELETE /player/:_id`, `DELETE /room/:code`, `GET /player` не потребують автентифікації | NFR-05 | Захистити endpoint-и, перевіряти права хоста |
| Логи через `console.log`, немає метрик і health-check | NFR-06 | Логер pino, `prom-client`, `/healthz`, `/readyz` |
| `Dockerfile` і `docker-compose.yml` додано в `.gitignore` | NFR-07, NFR-10 | Додати їх у репозиторій (принцип «усе в Git») |
| Хардкод спеціальної кімнати `ELI4W0` у `room.handler.ts` | NFR-09 | Винести в конфігурацію |
| Немає тестів і CI | NFR-07, NFR-09 | GitHub Actions + Vitest |

---

## 3. Життєвий цикл та методологія

### 3.1. Обрана методологія: Scrum + DevOps

Проєкт розробляє невелика команда (2–3 розробники). Вимоги до продукту змінюються залежно від того, які ігри подобаються гравцям. Тому обрано **Scrum** з короткими ітераціями:

| Елемент Scrum | Як застосовується в проєкті |
|---|---|
| Спринт | 2 тижні; ціль спринту — зазвичай одна нова гра або одна функція платформи |
| Product Backlog | GitHub Issues + GitHub Projects (дошка Kanban); User Stories з розділу 1.3 + технічний борг з розділу 2.1 |
| Sprint Planning | Вибір історій; для кожної історії, що зачіпає архітектуру, — чернетка ADR (статус *Proposed*) |
| Daily Scrum | Короткий щоденний синк; огляд дашборда Grafana (стан staging) |
| Sprint Review | Демонстрація на **staging-середовищі**, а не на локальній машині розробника |
| Retrospective | Окрім процесу, аналізуються DORA-метрики та інциденти спринту |
| Definition of Done | Код пройшов review у Pull Request → CI зелений → тести ≥ 70 % для ігрової логіки → образ зібрано й проскановано → розгорнуто на staging → є метрики й логи для нової функції → оновлено ADR/діаграми, якщо змінилася архітектура |

### 3.2. Від класичних моделей і RUP до безперервної доставки

| Аспект | Каскадна модель / класичний RUP | Scrum + DevOps (наш проєкт) |
|---|---|---|
| Фази | RUP: Inception → Elaboration → Construction → Transition, з ітераціями всередині фаз | Усі «фази» відбуваються в кожному спринті, а шлях від коміту до готового до production артефакту займає хвилини |
| Розгортання | Окрема фаза *Transition* наприкінці; виконує окрема команда Ops | Безперервне: кожне злиття в `master` автоматично потрапляє на staging; у production — за кнопкою після Sprint Review (Continuous Delivery) |
| Архітектура | Повна специфікація (SAD) на фазі Elaboration | «Достатньо архітектури наперед»: C4 рівнів 1–2 + ADR; документація еволюціонує разом із кодом (Architecture as Code) |
| Інфраструктура | Налаштовується вручну адміністраторами | Infrastructure as Code: Dockerfile, docker-compose, Helm, Terraform — у тому ж репозиторії |
| Якість | Тестування — окрема фаза після кодування | Тести — частина CI на кожен коміт (shift-left), Definition of Done включає автоматичні перевірки |
| Зворотний зв'язок | Від користувачів — після релізу (місяці) | Від CI — за хвилини; від користувачів — кожні 2 тижні; з production — постійно через метрики й алерти |
| Відповідальність | «Стіна» між Dev і Ops | Команда відповідає за сервіс від коміту до production («you build it, you run it») |

Що варто зберегти з RUP: орієнтацію на архітектуру й керування ризиками на ранніх етапах. Саме тому в першому спринті (аналог Inception/Elaboration — **Sprint 0**) створюються ці діаграми, НФВ та перші ADR.

### 3.3. Як практики DevOps вбудовуються в спринт

```mermaid
flowchart LR
    subgraph SPRINT["Спринт (2 тижні)"]
        direction LR
        P["Plan<br/>Sprint Planning,<br/>User Stories, ADR"] --> C["Code<br/>feature-гілка,<br/>Pull Request"]
        C --> B["Build<br/>GitHub Actions:<br/>lint, tsc, vite build"]
        B --> T["Test<br/>Vitest, npm audit,<br/>Trivy, CodeQL"]
        T --> R["Release<br/>Docker-образ<br/>з тегом SHA → GHCR"]
        R --> D["Deploy<br/>staging — автоматично,<br/>prod — після Review"]
        D --> O["Operate<br/>Kubernetes, HPA,<br/>rolling update"]
        O --> M["Monitor<br/>Prometheus, Grafana,<br/>Loki, алерти"]
    end
    M -. "інциденти, метрики,<br/>відгуки гравців" .-> P
```

**Гілкування:** GitHub Flow (короткі feature-гілки → Pull Request → `master`). Кожен PR запускає CI; злиття можливе лише після зеленого CI та одного approve.

**Метрики процесу (DORA)**, які команда відстежує на ретроспективах:
- Deployment Frequency — ціль: ≥ 1 розгортання на staging на день, ≥ 1 у production на спринт;
- Lead Time for Changes — ціль: < 1 дня від злиття до production-готовності;
- Change Failure Rate — ціль: < 15 %;
- MTTR — ціль: < 1 год.

---

## 4. Архітектурне проєктування

Повна модель описана в Structurizr DSL у файлі [`architecture/workspace.dsl`](architecture/workspace.dsl). З неї генеруються представлення System Context, Container і Deployment (Structurizr Lite: `docker run -it --rm -p 8080:8080 -v $(pwd)/docs/architecture:/usr/local/structurizr structurizr/lite`). Нижче — ті самі діаграми в Mermaid (у нотації C4: Person, Software System, Container), щоб їх було видно прямо на GitHub. Пунктиром позначено заплановані контейнери.

### 4.1. C4 Рівень 1 — System Context

```mermaid
flowchart TB
    player["<b>Гравець</b><br/>[Person]<br/>Створює нікнейм і кімнати,<br/>приєднується за кодом і грає"]
    host["<b>Хост кімнати</b><br/>[Person]<br/>Керує кімнатою<br/>та вибором гри"]
    ops["<b>Оператор / DevOps</b><br/>[Person]<br/>Розгортає систему,<br/>стежить за станом"]

    games["<b>Games Webpage</b><br/>[Software System]<br/>Платформа онлайн-ігор<br/>у кімнатах у реальному часі"]

    github["<b>GitHub</b><br/>[External System]<br/>Репозиторій, Actions (CI/CD),<br/>Container Registry"]
    cloud["<b>Хмарний провайдер</b><br/>[External System]<br/>Kubernetes, балансувальник,<br/>DNS, TLS"]
    tg["<b>Telegram</b><br/>[External System]<br/>Канал алертів"]

    player -- "Грає в ігри<br/>[HTTPS / WSS]" --> games
    host -- "Керує кімнатою, обирає гру<br/>[HTTPS / WSS]" --> games
    ops -- "Переглядає дашборди та логи<br/>[HTTPS]" --> games
    github -- "Збирає й розгортає образи<br/>[GitHub Actions + Helm]" --> cloud
    cloud -- "Хостить" --> games
    games -- "Надсилає алерти<br/>[HTTPS Bot API]" --> tg

    classDef person fill:#08427b,stroke:#052e56,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef ext fill:#999999,stroke:#6b6b6b,color:#fff
    class player,host,ops person
    class games system
    class github,cloud,tg ext
```

### 4.2. C4 Рівень 2 — Container

Контейнери, які вже існують у репозиторії: **SPA**, **API/Realtime Server**, **MongoDB**. **Redis** і **стек моніторингу** — цільова архітектура з НФВ (ADR-0003, NFR-06).

```mermaid
flowchart TB
    player["<b>Гравець / Хост</b><br/>[Person]<br/>Браузер на ПК або смартфоні"]

    subgraph GW["Games Webpage [Software System]"]
        direction TB
        web["<b>Web Server</b><br/>[Container: nginx]<br/>Віддає зібрану SPA,<br/>gzip, кешування статики"]
        spa["<b>Single-Page Application</b><br/>[Container: React 19, Vite, TypeScript,<br/>TanStack Router, Tailwind]<br/>Лобі, кімнати, екрани ігор"]
        api["<b>API & Realtime Server</b><br/>[Container: Node.js, Express 5,<br/>Socket.IO 4, Mongoose, zod]<br/>REST API, WebSocket-події,<br/>ігрова логіка"]
        mongo[("<b>Database</b><br/>[Container: MongoDB]<br/>Колекції players, rooms")]
        redis[("<b>Realtime State Store</b><br/>[Container: Redis — план, ADR-0003]<br/>Стан ігор, таймери,<br/>pub/sub адаптер Socket.IO")]
        mon["<b>Monitoring</b><br/>[Container: Prometheus, Grafana,<br/>Loki — план]<br/>Метрики, логи, алерти"]
    end

    player -- "Відкриває сайт<br/>[HTTPS]" --> web
    web -- "Доставляє статичні файли<br/>[HTTPS]" --> spa
    spa -- "Гравці, кімнати; cookie playerId<br/>[JSON / HTTPS, axios]" --> api
    spa <-- "join-room, ttt:place-sign, vll:score-point /<br/>update-room, ttt:update-game<br/>[Socket.IO / WSS]" --> api
    api -- "Читає та записує<br/>[Mongoose / TCP 27017]" --> mongo
    api -. "Стан ігор, pub/sub<br/>[RESP / TCP 6379]" .-> redis
    mon -. "Збирає /metrics<br/>[HTTP]" .-> api

    classDef person fill:#08427b,stroke:#052e56,color:#fff
    classDef container fill:#438dd5,stroke:#2e6295,color:#fff
    classDef planned fill:#9cc3ea,stroke:#2e6295,color:#000,stroke-dasharray: 5 5
    class player person
    class web,spa,api,mongo container
    class redis,mon planned
    style GW fill:#ffffff,stroke:#444,stroke-dasharray: 6 4
```

**Опис контейнерів:**

| Контейнер | Технології | Відповідальність | Одиниця розгортання |
|---|---|---|---|
| SPA | React 19, Vite 7, TanStack Router, Tailwind 4, axios, socket.io-client | Маршрути `/player/create`, `/room/actions/join`, `/room/:code/game/...`; провайдери стану (Room, Game, TTT, VLL) | Статичні файли в образі nginx |
| API & Realtime Server | Node.js, Express 5, Socket.IO 4, Mongoose 9, zod, helmet, cors | REST `/player`, `/room`; WebSocket-обробники `room`, `tic-tac-toe`, `very-loud-librarians`; валідація | Docker-образ, Deployment у Kubernetes (≥ 2 репліки) |
| Database | MongoDB 7 | Довготривалі дані: гравці, кімнати | Керований MongoDB Atlas (replica set із 3 вузлів) |
| Realtime State Store | Redis 7 | Короткоживучий стан ігор, pub/sub між репліками | Керований Redis або StatefulSet |
| Monitoring | Prometheus, Grafana, Loki, Alertmanager | Observability (NFR-06) | Helm-чарт `kube-prometheus-stack` |

### 4.3. Модель 4+1: Deployment (Physical) View

Модель 4+1 Кручтена описує систему з п'яти точок зору. Для DevOps найважливіший **фізичний вигляд**: він показує, як контейнери C4 відображаються на інфраструктуру. Передбачено два середовища.

#### a) Локальне середовище (Docker Compose) — реалізовано в ЛР 2

Файл `docker-compose.yml` у корені репозиторію. Redis поки не додано: ADR-0003 має статус *Proposed*.

```mermaid
flowchart LR
    Browser["Браузер<br/>http://localhost:8080"] -->|"8080 (єдиний опублікований порт)"| FE

    subgraph HOST["Docker Engine — проєкт games-webpage"]
        subgraph FNET["frontend-net (bridge)"]
            FE["frontend<br/>nginx-unprivileged, uid 101<br/>SPA + reverse proxy :8080"]
            BE["backend<br/>node:22-alpine, user node<br/>Express + Socket.IO :12250<br/>(expose, без публікації)"]
        end
        subgraph BNET["backend-net (internal: true)"]
            BE2(("backend"))
            DB[("mongo:7.0 :27017<br/>volume mongo-data")]
        end
    end

    FE -->|"/api/* , /socket.io/*"| BE
    BE --- BE2
    BE2 -->|"MONGO_URI (games_app, readWrite)"| DB
    FE -. "немає маршруту" .-x DB
```

#### a2) Staging-ВМ (libvirt/KVM) — реалізовано в ЛР 4

Описано в `infra/terraform` (provisioning) та `infra/ansible` (конфігурація). На ВМ розгортається той самий Docker Compose стек, що й локально (ЛР 5).

```mermaid
flowchart TB
    Dev["Оператор<br/>terraform / ansible-playbook"]
    subgraph HOST["Linux-гіпервізор (KVM + libvirt)"]
        subgraph NET["libvirt_network games-staging-net — NAT 10.10.10.0/24"]
            subgraph VM["libvirt_domain games-staging-app-01 — Ubuntu 24.04, 2 vCPU, 2 ГБ, 20 ГБ<br/>ufw: deny incoming; allow 22 (limit), 80, 443 · fail2ban"]
                DK["Docker Engine + Compose<br/>frontend :80 → nginx · backend · mongo"]
            end
        end
        POOL[("storage pool games-staging<br/>base qcow2 + COW-диск + cloud-init ISO")]
    end
    Dev -->|"SSH :22 (ключ)"| VM
    Dev -->|"HTTP :80"| VM
    VM --- POOL
```

#### b) Production — хмарний Kubernetes

```mermaid
flowchart TB
    User["Гравці<br/>(браузер)"] -->|"HTTPS / WSS 443"| DNS["DNS + CDN<br/>(Cloudflare)"]
    DNS --> LB["Cloud Load Balancer"]

    subgraph K8S["Kubernetes-кластер (регіон eu-central, 2 зони доступності)"]
        direction TB
        ING["Ingress NGINX<br/>TLS (cert-manager),<br/>sticky sessions для /socket.io"]

        subgraph NS_APP["namespace: games-prod"]
            direction LR
            subgraph AZ1["Зона A"]
                WEB1["Pod: web (nginx + SPA)"]
                API1["Pod: api (Node.js)"]
            end
            subgraph AZ2["Зона B"]
                WEB2["Pod: web (nginx + SPA)"]
                API2["Pod: api (Node.js)"]
            end
            HPA["HPA: api 2..10 реплік<br/>(CPU 70 %, кількість WS)"]
        end

        subgraph NS_MON["namespace: monitoring"]
            PROM["Prometheus"] --> GRAF["Grafana"]
            LOKI["Loki"] --> GRAF
            AM["Alertmanager"]
        end
    end

    subgraph MANAGED["Керовані сервіси"]
        ATLAS[("MongoDB Atlas<br/>replica set × 3")]
        REDIS[("Managed Redis<br/>primary + replica")]
    end

    LB --> ING
    ING -->|"/"| WEB1 & WEB2
    ING -->|"/api, /socket.io"| API1 & API2
    API1 & API2 -->|"TLS 27017"| ATLAS
    API1 & API2 -->|"TLS 6379<br/>Socket.IO redis-adapter"| REDIS
    PROM -.->|"scrape /metrics"| API1 & API2
    AM -.-> TG["Telegram"]
    HPA -.-> API1 & API2
```

**Відповідність контейнерів C4 вузлам розгортання:**

| Контейнер C4 | Development | Production | Обґрунтування (НФВ) |
|---|---|---|---|
| SPA + Web Server | Контейнер `frontend` (nginx-unprivileged) | Deployment `web`, 2 репліки, образ `nginx:alpine` | NFR-03 |
| API & Realtime Server | Контейнер `backend` (node:22-alpine) | Deployment `api`, 2–10 реплік з HPA, у 2 зонах | NFR-01, NFR-03, NFR-04 |
| Database | `mongo:7.0`, том `mongo-data`, мережа `backend-net` | MongoDB Atlas, replica set × 3, щоденні snapshots | NFR-03, NFR-08 |
| Realtime State Store | — (ADR-0003, Proposed) | Managed Redis (primary + replica) | NFR-01, NFR-04 |
| Monitoring | — (опційно) | `kube-prometheus-stack` + Loki | NFR-06 |

#### c) Сценарій (+1 у моделі 4+1): «Гравець приєднується до кімнати та робить хід»

Сценарії поєднують решту представлень. Цей сценарій показує, як контейнери взаємодіють, і пояснює, навіщо потрібен Redis під час масштабування.

```mermaid
sequenceDiagram
    autonumber
    actor P as Гравець
    participant SPA as SPA (React)
    participant API as API & Realtime (репліка N)
    participant DB as MongoDB
    participant R as Redis (pub/sub + стан)

    P->>SPA: Вводить код кімнати
    SPA->>API: POST /room/{code}/players (cookie playerId)
    API->>DB: findOne(room) + addPlayer
    DB-->>API: room
    API-->>SPA: 200 OK
    SPA->>API: WS connect (auth: playerId)
    SPA->>API: emit join-room(code)
    API->>R: publish update-room
    R-->>API: доставка на всі репліки
    API-->>SPA: update-room (усім гравцям кімнати)
    P->>SPA: Ставить знак у клітинку
    SPA->>API: emit ttt:place-sign
    API->>R: GET/SET стан гри
    API-->>SPA: ttt:update-game (усім гравцям кімнати)
```

#### d) Інші представлення 4+1 (коротко)

| Представлення | Зміст для Games Webpage |
|---|---|
| Logical View | Доменні сутності: `Player` (nickname), `Room` (code, hostId, playersId[], maxPlayers, game, isGameStillOn), стани ігор `TTTBoardState`, `VllBoardState` |
| Process View | Один процес Node.js на репліку; event loop обробляє REST і WebSocket; таймери раундів (зараз `setTimeout`, ціль — TTL у Redis) |
| Development View | Монорепозиторій: `frontend/` і `backend/`; у backend — модулі за сутностями (`models/player`, `models/room`, `models/games/*`) і шар `socket/handlers`; нова гра = новий модуль стану + обробник + маршрут у SPA |
| Physical View | Розділ 4.3 a–b |
| Scenarios | Розділ 4.3 c |

---

## 5. Architecture Decision Records

| № | Рішення | Статус |
|---|---|---|
| [ADR-0000](adr/0000-use-markdown-adr.md) | Фіксувати архітектурні рішення у форматі MADR у Git | Accepted |
| [ADR-0001](adr/0001-tech-stack.md) | Технологічний стек: TypeScript повністю (React + Vite / Node.js + Express + Socket.IO) | Accepted |
| [ADR-0002](adr/0002-mongodb-database.md) | MongoDB як основна база даних | Accepted |
| [ADR-0003](adr/0003-redis-for-realtime-scaling.md) | Redis для стану ігор і горизонтального масштабування Socket.IO | Proposed |
| [ADR-0004](adr/0004-container-base-images.md) | Базові Docker-образи: `node:22-alpine`, `nginx-unprivileged:alpine` | Accepted |
| [ADR-0005](adr/0005-network-isolation-single-entrypoint.md) | Ізоляція мереж Compose і nginx як єдина точка входу | Accepted |
| [ADR-0006](adr/0006-ci-platform-versioning-quality-gates.md) | CI на GitHub Actions, теги образів SHA/SemVer, Quality Gates | Accepted |
| [ADR-0007](adr/0007-branching-github-flow.md) | GitHub Flow, захист гілки `main` | Accepted |
| [ADR-0008](adr/0008-iac-libvirt-terraform-ansible.md) | IaC: libvirt/KVM, локальний стан Terraform, розподіл Terraform ↔ Ansible | Accepted |
| [ADR-0009](adr/0009-cd-strategy-and-observability-stack.md) | CD у staging, секрети (Ansible Vault + GitHub Secrets), стек спостережуваності | Accepted |

---

## Висновки

1. Сформульовано бізнес-ідею платформи Games Webpage і 13 User Stories (9 вже реалізовані в репозиторії, 4 — у беклозі).
2. Визначено 10 вимірюваних НФВ. Кожна з них веде до конкретного DevOps-рішення: Kubernetes з HPA і sticky sessions (масштабованість), replica set і кілька зон доступності (доступність), Prometheus/Grafana/Loki (observability), TLS, секрети та сканування залежностей (безпека).
3. Аналіз коду показав головний архітектурний ризик: стан ігор у пам'яті процесу не дає масштабувати backend горизонтально. Рішення запропоновано в ADR-0003.
4. Обрано Scrum з 2-тижневими спринтами. Практики DevOps (CI на кожен PR, автоматичне розгортання на staging, моніторинг) вбудовані в Definition of Done і події Scrum. Так фаза *Transition* з RUP стає безперервним процесом.
5. Архітектура описана як код (Structurizr DSL + Mermaid + ADR у Markdown) і зберігається в Git поруч із кодом. Зміни архітектури проходять ту саму процедуру Pull Request, що й код.
