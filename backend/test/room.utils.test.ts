import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
    generateRoomCode,
    ROOM_CODE_ALPHABET,
    ROOM_CODE_LENGTH
} from "../src/models/room/room.utils";

describe("generateRoomCode", () => {
    it("завжди повертає 6 символів з дозволеного алфавіту (10 000 спроб)", () => {
        const pattern = new RegExp(
            `^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`
        );
        for (let i = 0; i < 10_000; i++) {
            const code = generateRoomCode();
            assert.match(code, pattern, `invalid code: "${code}"`);
        }
    });

    it("генерує різні коди", () => {
        const codes = new Set(Array.from({ length: 1000 }, generateRoomCode));
        assert.ok(codes.size > 990);
    });

    it("регресія: стара реалізація давала короткий код для Math.random() = 0.5", () => {
        const legacy = (r: number) =>
            r.toString(36).substring(2, 8).toUpperCase();
        assert.equal(legacy(0.5), "I"); // 1 символ замість 6 — причина виправлення
    });
});
