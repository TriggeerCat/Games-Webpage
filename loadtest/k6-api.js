// Навантажувальний тест REST API (верифікація NFR-02, NFR-03).
// Запуск з гіпервізора:
//   docker run --rm -i --network host -e BASE_URL=http://10.10.10.10 grafana/k6:latest run - < loadtest/k6-api.js
import { check, sleep } from "k6";
import http from "k6/http";

const BASE = __ENV.BASE_URL || "http://10.10.10.10";
const JSON_HEADERS = { "Content-Type": "application/json" };

export const options = {
    scenarios: {
        ramp: {
            executor: "ramping-vus",
            startVUs: 0,
            stages: [
                { duration: "1m", target: 20 }, // розігрів
                { duration: "3m", target: 50 }, // цільове навантаження
                { duration: "1m", target: 100 }, // пік
                { duration: "1m", target: 0 } // спад
            ]
        }
    },
    thresholds: {
        http_req_failed: ["rate<0.01"], // < 1 % помилок
        "http_req_duration{type:api}": ["p(95)<300"], // NFR-02
        checks: ["rate>0.99"]
    }
};

export default function () {
    const nickname = `k6-${__VU}-${__ITER}`.slice(0, 20);

    const player = http.post(
        `${BASE}/api/player`,
        JSON.stringify({ nickname }),
        {
            headers: JSON_HEADERS,
            tags: { type: "api", name: "POST /player" }
        }
    );
    check(player, { "player created (201)": (r) => r.status === 201 });

    const room = http.post(
        `${BASE}/api/room`,
        JSON.stringify({ maxPlayers: 4 }),
        {
            headers: JSON_HEADERS,
            tags: { type: "api", name: "POST /room" }
        }
    );
    check(room, { "room created (201)": (r) => r.status === 201 });

    if (room.status === 201) {
        const code = room.json("code");
        const got = http.get(`${BASE}/api/room/${code}`, {
            tags: { type: "api", name: "GET /room/:code" }
        });
        check(got, { "room found (200)": (r) => r.status === 200 });
    }

    const me = http.get(`${BASE}/api/player/me`, {
        tags: { type: "api", name: "GET /player/me" }
    });
    check(me, { "me (200)": (r) => r.status === 200 });

    const page = http.get(`${BASE}/`, {
        tags: { type: "static", name: "SPA" }
    });
    check(page, { "SPA (200)": (r) => r.status === 200 });

    sleep(1);
}
