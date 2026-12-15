import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";

import { TIC_TAC_TOE_SIGNS } from "../src/enums/ttt-signs.enum";
import { TTTBoardState } from "../src/models/games/tic-tac-toe/ttt.state";

const { X, O } = TIC_TAC_TOE_SIGNS;

// Math.random() < 0.5 -> перший хід O, >= 0.5 -> перший хід X
const createGame = (firstTurn: typeof X | typeof O) => {
    mock.method(Math, "random", () => (firstTurn === X ? 0.9 : 0.1));
    const game = new TTTBoardState();
    mock.restoreAll();
    return game;
};

describe("TTTBoardState (хрестики-нулики)", () => {
    afterEach(() => mock.restoreAll());

    it("починає з порожньої дошки 3x3", () => {
        const { board, currentTurn } = createGame(X).getState();
        assert.equal(board.length, 9);
        assert.ok(board.every((cell) => cell === null));
        assert.equal(currentTurn, X);
    });

    it("ставить знак і передає хід супернику", () => {
        const game = createGame(X);
        game.placeSign(4, X);
        const { board, currentTurn } = game.getState();
        assert.equal(board[4], X);
        assert.equal(currentTurn, O);
    });

    it("ігнорує хід не у свою чергу", () => {
        const game = createGame(X);
        game.placeSign(0, O);
        assert.equal(game.getState().board[0], null);
        assert.equal(game.getState().currentTurn, X);
    });

    it("ігнорує хід у зайняту клітинку", () => {
        const game = createGame(X);
        game.placeSign(0, X);
        game.placeSign(0, O);
        assert.equal(game.getState().board[0], X);
        assert.equal(game.getState().currentTurn, O);
    });

    it("ігнорує позицію поза межами дошки", () => {
        const game = createGame(X);
        game.placeSign(-1, X);
        game.placeSign(9, X);
        assert.ok(game.getState().board.every((cell) => cell === null));
        assert.equal(game.getState().currentTurn, X);
    });

    const winningLines = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6]
    ];

    for (const line of winningLines) {
        it(`визначає перемогу за лінією ${line.join("-")}`, () => {
            const game = createGame(X);
            const others = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(
                (p) => !line.includes(p)
            );
            // X ходить по лінії, O — у вільні клітинки поза нею
            game.placeSign(line[0], X);
            game.placeSign(others[0], O);
            game.placeSign(line[1], X);
            game.placeSign(others[1], O);
            game.placeSign(line[2], X);
            assert.equal(game.getState().currentTurn, null);
        });
    }

    it("після перемоги ходи блокуються", () => {
        const game = createGame(X);
        [
            [0, X],
            [3, O],
            [1, X],
            [4, O],
            [2, X]
        ].forEach(([pos, sign]) =>
            game.placeSign(pos as number, sign as typeof X)
        );
        game.placeSign(8, O);
        assert.equal(game.getState().board[8], null);
        assert.equal(game.getState().currentTurn, null);
    });
});
