# ADR-0005: Ізоляція мереж і nginx як єдина точка входу (same-origin reverse proxy)

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** команда Games Webpage
- **Пов'язані вимоги:** NFR-05 (безпека), NFR-10 (портативність); 12-Factor III (Config)

## Context

Система має три контейнери: `frontend` (nginx + SPA), `backend` (Express + Socket.IO), `mongo`. До ЛР 2:

- SPA зверталася до backend за абсолютною адресою з `VITE_BACKEND_URL`. Vite вбудовує цю змінну в JS **під час збирання**, тож для кожного середовища потрібен окремий образ. Це порушує принцип «build once, run anywhere».
- Браузер ходив на інший origin (порт 12250), тому потрібні CORS і cross-origin cookie.
- Якщо всі сервіси в одній мережі Compose за замовчуванням, frontend-контейнер може напряму підключитися до MongoDB, хоча йому це не потрібно.

## Considered Options

1. **Одна мережа за замовчуванням, усі порти опубліковані.** Найпростіше, але БД доступна з хоста і з frontend.
2. **Дві мережі, backend публікує свій порт, SPA ходить на нього напряму.** БД ізольована, але лишаються CORS, два публічні порти і залежність образу frontend від адреси backend.
3. **Дві мережі + nginx як reverse proxy (same-origin).** Назовні опубліковано лише порт nginx. Він віддає SPA, проксує `/api/*` → `backend:12250/*` і `/socket.io/*` → `backend:12250/socket.io/*`.

## Decision

Обрано **варіант 3**:

| Мережа | Учасники | Особливості |
|---|---|---|
| `frontend-net` | frontend, backend | звичайна bridge |
| `backend-net` | backend, mongo | `internal: true` — без маршруту назовні |

- Опубліковано **тільки** порт `8080` контейнера frontend. Backend лише `expose: 12250` (видно в мережі, але не на хості); MongoDB порт не публікує взагалі.
- MongoDB перебуває тільки в `backend-net`: її не бачить ані хост, ані frontend-контейнер.
- SPA використовує відносні адреси (`/api`, той самий origin для Socket.IO), якщо `VITE_BACKEND_URL` не задано. Для `npm run dev` без Docker змінна і далі працює.
- Адреса backend для nginx задається змінною `BACKEND_UPSTREAM` (шаблон `default.conf.template` + envsubst у nginx-unprivileged), а не захардкоджена в образі.
- Backend отримує окремого користувача MongoDB `games_app` з роллю `readWrite` лише на свою БД. Root-обліковий запис використовується тільки для ініціалізації.

## Consequences

**Позитивні:**
- Принцип найменших привілеїв на мережевому рівні: компрометація frontend не дає прямого доступу до БД.
- Один образ frontend для dev, staging і production. Ця сама схема переходить у Kubernetes: Ingress замінить nginx-проксі, NetworkPolicy замінить мережі Compose.
- Немає CORS і cross-origin cookie: SPA й API мають один origin.

**Негативні / компроміси:**
- nginx стає обов'язковою ланкою для API (додаткові ~1 мс і ще одна точка відмови в локальному середовищі).
- nginx визначає IP `backend` під час старту. Якщо контейнер backend пересоздано з новою IP-адресою, потрібен `docker compose restart frontend` (або `resolver 127.0.0.11` у конфігурації nginx).
- Для налагодження API напряму (Postman) потрібен `docker compose exec` або тимчасова публікація порту через `docker-compose.override.yml`.
- Скрипт ініціалізації MongoDB виконується лише на порожньому томі: зміна пароля потребує `docker compose down -v` або ручного `updateUser`.
