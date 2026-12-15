import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";

import type { NextFunction, Request, Response } from "express";

import {
    Counter,
    formatLabels,
    Gauge,
    Histogram,
    httpMetricsMiddleware,
    httpRequestDuration,
    httpRequestsTotal,
    Registry,
    registry,
    routeLabel
} from "../src/metrics/metrics";

describe("formatLabels", () => {
    it("порожні мітки -> порожній рядок", () => {
        assert.equal(formatLabels({}), "");
    });

    it("сортує ключі та екранує спецсимволи", () => {
        assert.equal(
            formatLabels({ b: 'say "hi"', a: "x\\y\nz" }),
            '{a="x\\\\y\\nz",b="say \\"hi\\""}'
        );
    });
});

describe("Counter", () => {
    it("рахує окремо для кожного набору міток", () => {
        const c = new Counter("test_total", "help");
        c.inc({ code: "200" });
        c.inc({ code: "200" }, 2);
        c.inc({ code: "500" });
        assert.equal(c.get({ code: "200" }), 3);
        assert.equal(c.get({ code: "500" }), 1);
        assert.equal(c.get({ code: "404" }), 0);
        assert.match(c.render(), /# TYPE test_total counter/);
        assert.match(c.render(), /test_total\{code="200"\} 3/);
    });

    it("не дозволяє зменшувати значення", () => {
        assert.throws(() => new Counter("c_total", "h").inc({}, -1));
    });

    it("відхиляє некоректне ім'я метрики", () => {
        assert.throws(() => new Counter("1bad-name", "h"));
    });
});

describe("Gauge", () => {
    it("віддає встановлене значення", () => {
        const g = new Gauge("g_value", "h");
        g.set(5, { room: "a" });
        assert.match(g.render(), /g_value\{room="a"\} 5/);
    });

    it("обчислює число в момент scrape", () => {
        let n = 1;
        const g = new Gauge("g_dynamic", "h", () => n);
        n = 7;
        assert.match(g.render(), /^g_dynamic 7$/m);
    });

    it("обчислює набір семплів у момент scrape", () => {
        const g = new Gauge("g_samples", "h", () => [
            { labels: { k: "1" }, value: 10 },
            { labels: { k: "2" }, value: 20 }
        ]);
        const out = g.render();
        assert.match(out, /g_samples\{k="1"\} 10/);
        assert.match(out, /g_samples\{k="2"\} 20/);
    });
});

describe("Histogram", () => {
    it("рахує кумулятивні бакети, суму і кількість", () => {
        const h = new Histogram("h_seconds", "h", [1, 0.1]);
        h.observe(0.05, { r: "x" });
        h.observe(0.5, { r: "x" });
        h.observe(3, { r: "x" });
        const out = h.render();
        assert.match(out, /h_seconds_bucket\{le="0.1",r="x"\} 1/);
        assert.match(out, /h_seconds_bucket\{le="1",r="x"\} 2/);
        assert.match(out, /h_seconds_bucket\{le="\+Inf",r="x"\} 3/);
        assert.match(out, /h_seconds_sum\{r="x"\} 3.55/);
        assert.match(out, /h_seconds_count\{r="x"\} 3/);
    });

    it("потребує хоча б один бакет", () => {
        assert.throws(() => new Histogram("h_empty", "h", []));
    });
});

describe("Registry", () => {
    it("не дозволяє реєструвати метрику двічі", () => {
        const r = new Registry();
        r.register(new Counter("dup_total", "h"));
        assert.throws(() => r.register(new Counter("dup_total", "h")));
    });

    it("рендерить усі метрики застосунку і закінчується переносом рядка", () => {
        const out = registry.render();
        for (const name of [
            "http_requests_total",
            "http_request_duration_seconds",
            "socketio_events_total",
            "process_resident_memory_bytes",
            "nodejs_heap_used_bytes",
            "process_cpu_seconds_total",
            "process_start_time_seconds"
        ]) {
            assert.match(out, new RegExp(`# TYPE ${name} `));
        }
        assert.ok(out.endsWith("\n"));
    });
});

// ---------- middleware
const fakeExchange = (
    path: string,
    method: string,
    route?: { path: string },
    baseUrl = ""
) => {
    const res = Object.assign(new EventEmitter(), { statusCode: 200 });
    const req = { path, method, route, baseUrl };
    return {
        req: req as unknown as Request,
        res: res as unknown as Response & EventEmitter,
        raw: res
    };
};

describe("routeLabel", () => {
    it("використовує шаблон маршруту з baseUrl", () => {
        const { req } = fakeExchange(
            "/room/ABC123",
            "GET",
            { path: "/:code" },
            "/room"
        );
        assert.equal(routeLabel(req), "/room/:code");
    });

    it("unmatched для запитів без маршруту (404)", () => {
        const { req } = fakeExchange("/nope", "GET");
        assert.equal(routeLabel(req), "unmatched");
    });
});

describe("httpMetricsMiddleware", () => {
    it("після відповіді рахує запит і тривалість", () => {
        const { req, res, raw } = fakeExchange(
            "/player/me",
            "GET",
            { path: "/me" },
            "/player"
        );
        const labels = { method: "GET", route: "/player/me", status: "201" };
        const before = httpRequestsTotal.get(labels);
        let nextCalled = false;
        httpMetricsMiddleware(req, res, (() => {
            nextCalled = true;
        }) as NextFunction);
        assert.ok(nextCalled);
        raw.statusCode = 201;
        raw.emit("finish");
        assert.equal(httpRequestsTotal.get(labels), before + 1);
        assert.match(
            httpRequestDuration.render(),
            /http_request_duration_seconds_count\{method="GET",route="\/player\/me"\} \d+/
        );
    });

    it("не рахує самі запити до /metrics", () => {
        const { req, res, raw } = fakeExchange("/metrics", "GET");
        const before = registry.render();
        httpMetricsMiddleware(req, res, (() => undefined) as NextFunction);
        raw.emit("finish");
        assert.equal(raw.listenerCount("finish"), 0);
        assert.ok(before.length > 0);
    });
});
