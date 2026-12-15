import { describe, expect, it } from "vitest";

import { GAMES } from "./games.constants";

describe("GAMES", () => {
    it("має унікальні ідентифікатори ігор", () => {
        const ids = GAMES.map((game) => game.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it("ідентифікатори збігаються з переліком ігор backend", () => {
        // backend/src/enums/games.enum.ts
        expect(GAMES.map((game) => game.id).sort()).toEqual([
            "tic-tac-toe",
            "very-loud-librarians"
        ]);
    });

    it("мінімальна кількість гравців не менша за 2 і не більша за максимальну", () => {
        for (const game of GAMES) {
            expect(game.minPlayers).toBeGreaterThanOrEqual(2);
            if ("maxPlayers" in game) {
                expect(game.maxPlayers).toBeGreaterThanOrEqual(game.minPlayers);
            }
        }
    });

    it("кожна гра має назву і зображення з public/", () => {
        for (const game of GAMES) {
            expect(game.name.length).toBeGreaterThan(0);
            expect(game.image).toMatch(/^\/.+\.(png|svg|gif)$/);
        }
    });
});
