import { createServer } from "node:http";

import cookieParser from "cookie-parser";
import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import mongoose from "mongoose";

import { connectToDB } from "./db/mongoose";
import envData from "./env/env";
import {
    CONTENT_TYPE,
    Gauge,
    httpMetricsMiddleware,
    registry
} from "./metrics/metrics";
import { ApiError } from "./models/api/api.error";
import { apiRouter } from "./models/api/api.router";
import { addSocket } from "./socket";

const app = express();

const httpServer = createServer(app);

// Застосунок працює за reverse proxy (nginx у контейнері frontend)
app.set("trust proxy", 1);

app.use(
    cors({
        origin: envData.FRONTEND_URL,
        credentials: true
    })
);
app.use(helmet());
// RED-метрики для кожного HTTP-запиту (див. src/metrics)
app.use(httpMetricsMiddleware);
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health-check endpoints для Docker / Kubernetes
// liveness: процес живий і обробляє запити
app.get("/healthz", (req: Request, res: Response) => {
    res.status(200).json({ status: "ok", version: envData.APP_VERSION });
});
// readiness: є з'єднання з MongoDB (readyState 1 = connected)
app.get("/readyz", (req: Request, res: Response) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({
        status: ready ? "ready" : "not-ready"
    });
});

// Prometheus scrape endpoint. Доступний лише в мережі моніторингу:
// nginx не проксує /api/metrics назовні.
registry.register(
    new Gauge("app_info", "Application build information", () => [
        { labels: { version: envData.APP_VERSION }, value: 1 }
    ])
);
app.get("/metrics", (req: Request, res: Response) => {
    res.type(CONTENT_TYPE).send(registry.render());
});

app.use("/", apiRouter);

app.use(
    "/",
    (err: ApiError, req: Request, res: Response, next: NextFunction) => {
        const status = err.status || 500;
        const message = err.message || "Something went wrong";
        res.status(status).json({ status, message });
    }
);

process.on("uncaughtException", (error) => {
    console.log("Uncaught Exception", error);
    process.exit(1);
});

const io = addSocket(httpServer);

registry.register(
    new Gauge(
        "socketio_connected_clients",
        "Currently connected Socket.IO clients",
        () => io.engine.clientsCount
    )
);
registry.register(
    new Gauge(
        "socketio_active_rooms",
        "Game rooms with at least one connected client",
        () =>
            [...io.sockets.adapter.rooms.keys()].filter((r) =>
                /^[A-Z0-9]{6}$/.test(r)
            ).length
    )
);

// 12-Factor (IX. Disposability): коректне завершення за SIGTERM / SIGINT
let shuttingDown = false;
const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down gracefully...`);

    const forceExit = setTimeout(() => {
        console.error("Graceful shutdown timed out, forcing exit");
        process.exit(1);
    }, envData.SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    // io.close() закриває WebSocket-з'єднання і сам HTTP-сервер
    io.close(async () => {
        try {
            await mongoose.disconnect();
            console.log("Shutdown complete");
            process.exit(0);
        } catch (e) {
            console.error(e);
            process.exit(1);
        }
    });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

const start = async () => {
    try {
        await connectToDB();
        httpServer.listen(envData.SERVER_PORT, () => {
            const address = httpServer.address();
            const port = typeof address === "object" ? address?.port : address;
            console.log(`Server listening on port ${port}`);
        });
    } catch (e) {
        console.log(e);
    }
};

start().then();
