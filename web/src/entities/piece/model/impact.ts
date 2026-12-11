import type { PiecePassport } from "./types";

export function impactOf(piece: PiecePassport) {
    return {
        gwpGrams: piece.units * piece.gwpGramsPerUnit,
        waterLitres: piece.units * piece.waterLitresPerUnit,
    }
}