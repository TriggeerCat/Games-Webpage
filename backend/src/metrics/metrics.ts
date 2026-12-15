import type { NextFunction, Request, Response } from "express";

// Мінімальна реалізація формату Prometheus text exposition 0.0.4
// без зовнішніх залежностей (ADR-0009): Counter, Gauge, Histogram, Registry
// і middleware для RED-метрик HTTP (Rate, Errors, Duration).

export type Labels = Record<string, string>;

export const CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8";

const escapeLabelValue = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');

export const formatLabels = (labels: Labels): string => {
    const keys = Object.keys(labels).sort();
    if (keys.length === 0) return "";
    return `{${keys.map((k) => `${k}="${escapeLabelValue(labels[k])}"`).join(",")}}`;
};

const labelsKey = (labels: Labels) => formatLabels(labels);

interface Metric {
    readonly name: string;
    render(): string;
}

abstract class BaseMetric implements Metric {
    constructor(
        public readonly name: string,
        protected readonly help: string,
        protected readonly type: "counter" | "gauge" | "histogram"
    ) {
        if (!/^[a-zA-Z_:][a-zA-Z0-9_:]*$/.test(name)) {
            throw new Error(`Invalid metric name: ${name}`);
        }
    }

    protected header(): string {
        return `# HELP ${this.name} ${this.help}\n# TYPE ${this.name} ${this.type}`;
    }

    abstract render(): string;
}

export class Counter extends BaseMetric {
    private readonly values = new Map<string, number>();

    constructor(name: string, help: string) {
        super(name, help, "counter");
    }

    inc(labels: Labels = {}, by = 1): void {
        if (by < 0) throw new Error("Counter can only increase");
        const key = labelsKey(labels);
        this.values.set(key, (this.values.get(key) ?? 0) + by);
    }

    get(labels: Labels = {}): number {
        return this.values.get(labelsKey(labels)) ?? 0;
    }

    render(): string {
        const lines = [...this.values].map(
            ([labels, value]) => `${this.name}${labels} ${value}`
        );
        return [this.header(), ...lines].join("\n");
    }
}

type GaugeSample = { labels: Labels; value: number };

export class Gauge extends BaseMetric {
    private readonly values = new Map<string, number>();

    // collect — значення обчислюється в момент scrape (наприклад, кількість з'єднань)
    constructor(
        name: string,
        help: string,
        private readonly collect?: () => number | GaugeSample[]
    ) {
        super(name, help, "gauge");
    }

    set(value: number, labels: Labels = {}): void {
        this.values.set(labelsKey(labels), value);
    }

    render(): string {
        const lines = [...this.values].map(
            ([labels, value]) => `${this.name}${labels} ${value}`
        );
        if (this.collect) {
            const collected = this.collect();
            const samples =
                typeof collected === "number"
                    ? [{ labels: {}, value: collected }]
                    : collected;
            for (const s of samples) {
                lines.push(`${this.name}${formatLabels(s.labels)} ${s.value}`);
            }
        }
        return [this.header(), ...lines].join("\n");
    }
}

type HistogramState = {
    labels: Labels;
    counts: number[];
    sum: number;
    count: number;
};

export class Histogram extends BaseMetric {
    private readonly series = new Map<string, HistogramState>();
    private readonly buckets: number[];

    constructor(name: string, help: string, buckets: number[]) {
        super(name, help, "histogram");
        if (buckets.length === 0) throw new Error("Histogram needs buckets");
        this.buckets = [...buckets].sort((a, b) => a - b);
    }

    observe(value: number, labels: Labels = {}): void {
        const key = labelsKey(labels);
        let state = this.series.get(key);
        if (!state) {
            state = {
                labels,
                counts: this.buckets.map(() => 0),
                sum: 0,
                count: 0
            };
            this.series.set(key, state);
        }
        this.buckets.forEach((le, i) => {
            if (value <= le) state.counts[i] += 1;
        });
        state.sum += value;
        state.count += 1;
    }

    render(): string {
        const lines: string[] = [this.header()];
        for (const { labels, counts, sum, count } of this.series.values()) {
            this.buckets.forEach((le, i) => {
                const l = formatLabels({ ...labels, le: String(le) });
                lines.push(`${this.name}_bucket${l} ${counts[i]}`);
            });
            const inf = formatLabels({ ...labels, le: "+Inf" });
            lines.push(`${this.name}_bucket${inf} ${count}`);
            lines.push(`${this.name}_sum${formatLabels(labels)} ${sum}`);
            lines.push(`${this.name}_count${formatLabels(labels)} ${count}`);
        }
        return lines.join("\n");
    }
}

export class Registry {
    private readonly metrics = new Map<string, Metric>();

    register<T extends Metric>(metric: T): T {
        if (this.metrics.has(metric.name)) {
            throw new Error(`Metric already registered: ${metric.name}`);
        }
        this.metrics.set(metric.name, metric);
        return metric;
    }

    render(): string {
        return (
            [...this.metrics.values()].map((m) => m.render()).join("\n") + "\n"
        );
    }
}

// ---------------------------------------------------------------
// Метрики застосунку
// ---------------------------------------------------------------
export const registry = new Registry();

export const httpRequestsTotal = registry.register(
    new Counter(
        "http_requests_total",
        "Total HTTP requests by method, route and status code"
    )
);

export const httpRequestDuration = registry.register(
    new Histogram(
        "http_request_duration_seconds",
        "HTTP request duration in seconds",
        [0.005, 0.01, 0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2.5, 5]
    )
);

export const socketEventsTotal = registry.register(
    new Counter("socketio_events_total", "Socket.IO events received by name")
);

const startTimeSeconds = Math.floor(Date.now() / 1000);

registry.register(
    new Gauge(
        "process_resident_memory_bytes",
        "Resident memory size in bytes",
        () => process.memoryUsage().rss
    )
);
registry.register(
    new Gauge(
        "nodejs_heap_used_bytes",
        "V8 heap used in bytes",
        () => process.memoryUsage().heapUsed
    )
);
registry.register(
    new Gauge("process_cpu_seconds_total", "Total CPU time in seconds", () => {
        const { user, system } = process.cpuUsage();
        return (user + system) / 1e6;
    })
);
registry.register(
    new Gauge(
        "process_start_time_seconds",
        "Process start time (unix seconds)",
        () => startTimeSeconds
    )
);

// ---------------------------------------------------------------
// Express middleware: RED-метрики
// ---------------------------------------------------------------
type RouteRequest = Request & { route?: { path?: string } };

export const routeLabel = (req: RouteRequest): string =>
    // Шаблон маршруту (/room/:code), а не фактичний шлях (/room/ABC123),
    // щоб кількість часових рядів не росла з кожним кодом кімнати
    req.route?.path ? `${req.baseUrl}${req.route.path}` : "unmatched";

export const httpMetricsMiddleware = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    if (req.path === "/metrics") return next();

    const start = process.hrtime.bigint();
    res.on("finish", () => {
        const seconds = Number(process.hrtime.bigint() - start) / 1e9;
        const labels = {
            method: req.method,
            route: routeLabel(req as RouteRequest),
            status: String(res.statusCode)
        };
        httpRequestsTotal.inc(labels);
        httpRequestDuration.observe(seconds, {
            method: labels.method,
            route: labels.route
        });
    });
    next();
};
