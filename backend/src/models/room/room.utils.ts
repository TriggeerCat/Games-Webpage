import { randomInt } from "node:crypto";

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

// Раніше: Math.random().toString(36).substring(2, 8).toUpperCase()
// Для деяких значень Math.random() (наприклад 0.5 -> "0.i") код виходив коротшим
// за 6 символів і не проходив валідацію roomCodeSchema. Знайдено unit-тестом (ЛР 3).
export const generateRoomCode = (): string => {
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
    }
    return code;
};
