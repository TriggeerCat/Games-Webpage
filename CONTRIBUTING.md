# Як вносити зміни (GitHub Flow)

Модель розгалуження — **GitHub Flow** (обґрунтування: `docs/adr/0007-branching-github-flow.md`).

1. `main` — єдина довгоживуча гілка, завжди готова до розгортання. Прямий push заборонено.
2. Для кожної задачі — коротка гілка від `main`:
   `feat/<коротко>`, `fix/<коротко>`, `chore/<коротко>`, `docs/<коротко>`. Живе 1–3 дні.
3. Коміти — у стилі Conventional Commits: `feat: …`, `fix: …`, `ci: …`, `docs: …`.
4. Відкрити Pull Request у `main` (заповнити шаблон). CI запускається автоматично.
5. Злиття можливе, коли:
   - required check **CI passed** зелений;
   - є щонайменше **1 approve** від іншого учасника;
   - усі обговорення в PR вирішено;
   - гілка актуальна відносно `main`.
6. Злиття — **Squash and merge**. Гілка видаляється автоматично.
7. Реліз — git-тег `vX.Y.Z` на коміті в `main` (SemVer). CI публікує образи з тегами `X.Y.Z` і `X.Y`.

## Локальна перевірка перед push

```bash
cd backend  && npm ci && npm run lint && npm run format:check && npm run typecheck && npm run test:coverage
cd frontend && npm ci && npm run lint && npm run format:check && npm run typecheck && npm test
docker compose build && APP_VERSION=local ./scripts/smoke-test.sh
```
