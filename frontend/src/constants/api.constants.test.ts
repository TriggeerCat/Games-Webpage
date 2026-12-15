import { afterEach, describe, expect, it, vi } from "vitest";

describe("api.constants", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    it("без VITE_BACKEND_URL використовує той самий origin (nginx-проксі)", async () => {
        vi.stubEnv("VITE_BACKEND_URL", "");
        const { API_BASE_URL, SOCKET_URL } = await import("./api.constants");
        expect(API_BASE_URL).toBe("/api");
        expect(SOCKET_URL).toBeUndefined();
    });

    it("з VITE_BACKEND_URL звертається напряму до backend (vite dev)", async () => {
        vi.stubEnv("VITE_BACKEND_URL", "http://localhost:12250");
        const { API_BASE_URL, SOCKET_URL } = await import("./api.constants");
        expect(API_BASE_URL).toBe("http://localhost:12250");
        expect(SOCKET_URL).toBe("http://localhost:12250");
    });
});
