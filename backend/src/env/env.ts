import dotenv from "dotenv";
import z from "zod";

// 12-Factor (III. Config): уся конфігурація приходить зі змінних оточення.
// .env використовується лише для локального запуску без Docker.
dotenv.config();

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "production", "test"])
        .optional()
        .default("development"),

    // DB CONFIG
    MONGO_URI: z.url(),

    // SERVER CONFIG
    SERVER_PORT: z.coerce
        .number()
        .int()
        .min(1)
        .max(65535)
        .optional()
        .default(12250),
    SHUTDOWN_TIMEOUT_MS: z.coerce
        .number()
        .int()
        .min(0)
        .optional()
        .default(10000),

    // FRONTEND (CORS)
    FRONTEND_URL: z.url().optional().default("http://localhost:5173"),

    // Версія (тег образу) — встановлюється під час деплою, видно в /healthz і метриках
    APP_VERSION: z.string().trim().min(1).optional().default("dev"),

    // Кімната, яку не видаляють, коли з неї виходить хост (раніше було захардкоджено)
    PERSISTENT_ROOM_CODE: z.string().trim().optional().default("")
});

const env = envSchema.safeParse(process.env);

if (!env.success) {
    console.error(
        "Environment variables validation failure:",
        z.treeifyError(env.error)
    );
    throw new Error("Invalid environment variables");
}

const envData = env.data;

export default envData;
