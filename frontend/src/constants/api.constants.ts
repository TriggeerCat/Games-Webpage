// Адреса backend.
// - Локальна розробка (vite dev): VITE_BACKEND_URL=http://localhost:12250 у frontend/.env
// - Docker / production: змінна не задається, SPA звертається до того ж origin,
//   а nginx проксує /api/* і /socket.io/* до backend. Завдяки цьому один і той самий
//   образ працює в будь-якому середовищі (12-Factor: build once, run anywhere).
const backendUrl =
    (import.meta.env.VITE_BACKEND_URL as string | undefined) || "";

export const API_BASE_URL = backendUrl || "/api";
export const SOCKET_URL = backendUrl || undefined;
