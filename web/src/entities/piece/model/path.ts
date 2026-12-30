import {CHAIN, CONTRACTS} from '@/shared/config'

export function piecePath(pieceId: number): string {
    return `/piece/${CHAIN.slug}/${CONTRACTS.token}/${pieceId}`
}

export function isKnownDeployment(network: string | undefined, token: string | undefined): boolean {
    return network === CHAIN.slug && token?.toLowerCase() === CONTRACTS.token.toLowerCase()
}

export function parsePieceId(raw: string | undefined): number | null {
    if (!raw || !/^[1-9]\d{0,14}$/.test(raw)) return null
    return Number(raw)
}

export function receiptPath(pieceId: number): string {
    return `/receipt/${CHAIN.slug}/${CONTRACTS.token}/${pieceId}`
}