import type { PiecePassport } from "./types";

export function impactOf(piece: PiecePassport) {
    return {
        gwpGrams: piece.gwpGramsPerUnit === null ? null : piece.units * piece.gwpGramsPerUnit,
        waterLitres: piece.waterLitresPerUnit === null ? null : piece.units * piece.waterLitresPerUnit,
    }
}