import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { VLL_TEAMS } from "../src/enums/vll-teams.enum";
import { VllCategoriesDeck } from "../src/models/games/very-loud-librarians/vll.categories.deck";
import { VllLettersDeck } from "../src/models/games/very-loud-librarians/vll.letters.deck";
import { VllBoardState } from "../src/models/games/very-loud-librarians/vll.state";

describe("VllBoardState («Ну дуже гучні бібліотекарі»)", () => {
    it("має початковий стан: нульовий рахунок, раунд 0", () => {
        const state = new VllBoardState().getState();
        assert.deepEqual(state.scores, [0, 0]);
        assert.equal(state.currentRound, 0);
        assert.deepEqual(state.currentLetter, []);
        assert.deepEqual(state.currentCategory, []);
        assert.ok(Object.values(VLL_TEAMS).includes(state.currentTurn));
    });

    it("startRound збільшує номер раунду і передає хід іншій команді", () => {
        const game = new VllBoardState();
        const before = game.getState().currentTurn;
        game.startRound();
        const after = game.getState();
        assert.equal(after.currentRound, 1);
        assert.notEqual(after.currentTurn, before);
    });

    it("drawCard(true) відкриває 5 категорій і одну картку літер", () => {
        const game = new VllBoardState();
        game.drawCard(true);
        const { currentCategory, currentLetter } = game.getState();
        assert.equal(currentCategory.length, 5);
        assert.equal(
            new Set(currentCategory).size,
            5,
            "категорії не повторюються"
        );
        currentCategory.forEach((c) =>
            assert.ok(VllCategoriesDeck.includes(c))
        );
        assert.ok(
            VllLettersDeck.some(
                (card) => JSON.stringify(card) === JSON.stringify(currentLetter)
            )
        );
    });

    it("drawCard(false) змінює лише літеру, категорії лишаються", () => {
        const game = new VllBoardState();
        game.drawCard(true);
        const categories = [...game.getState().currentCategory];
        game.drawCard(false);
        assert.deepEqual(game.getState().currentCategory, categories);
    });

    it("не повторює картки: колода категорій вичерпується", () => {
        const game = new VllBoardState();
        const seen = new Set<string>();
        const rounds = Math.floor(VllCategoriesDeck.length / 5);
        for (let i = 0; i < rounds; i++) {
            game.drawCard(true);
            game.getState().currentCategory.forEach((c) => seen.add(c));
        }
        assert.equal(seen.size, rounds * 5);
    });

    it("після вичерпання колоди літер поточна літера не стає undefined", () => {
        const game = new VllBoardState();
        for (let i = 0; i < VllLettersDeck.length + 3; i++) {
            game.drawCard(false);
        }
        assert.ok(Array.isArray(game.getState().currentLetter));
        assert.equal(game.getState().currentLetter.length, 3);
    });

    it("scorePoints нараховує очки команді, що зараз ходить", () => {
        const game = new VllBoardState();
        const idx = game.getState().currentTurn === VLL_TEAMS.TEAM_G ? 0 : 1;
        game.scorePoints(1);
        game.scorePoints(2);
        assert.equal(game.getState().scores[idx], 3);
        assert.equal(game.getState().scores[1 - idx], 0);
    });

    it("endRound додає 2 бали і очищає картки", () => {
        const game = new VllBoardState();
        game.startRound();
        game.drawCard(true);
        const idx = game.getState().currentTurn === VLL_TEAMS.TEAM_G ? 0 : 1;
        game.endRound();
        const state = game.getState();
        assert.equal(state.scores[idx], 2);
        assert.deepEqual(state.currentLetter, []);
        assert.deepEqual(state.currentCategory, []);
    });
});
