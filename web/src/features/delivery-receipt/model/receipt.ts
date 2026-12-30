import { verifyTypedData, type Address, type Hex } from 'viem'
import { CHAIN, CONTRACTS } from '@/shared/config'

export const RECEIPT_VALIDITY_SECONDS = 24 * 60 * 60

export function receiptDomain() {
    return {
        name: 'MaterialPassportDelivery',
        version: '1',
        chainId: CHAIN.id,
        verifyingContract: CONTRACTS.receipts as Address,
    } as const
}

export const RECEIPT_TYPES = {
    Receipt: [
        {name: 'pieceId', type: 'uint256'},
        {name: 'amount', type: 'uint256'},
        {name: 'signedAt', type: 'uint48'},
    ],
} as const

export interface ReceiptMessage {
    pieceId: bigint
    amount: bigint
    signedAt: number
}

export interface ReceiptPayload {
    signedAt: number
    signature: Hex
}

const toBase64Url = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64Url = (text: string) => atob(text.replace(/-/g, '+').replace(/_/g, '/'))

export function encodePayload(payload: ReceiptPayload): string {
    return toBase64Url(JSON.stringify({s: payload.signedAt, g: payload.signature}))
}

export function decodePayload(raw: string): ReceiptPayload | null {
    try {
        const text = raw.trim()
        if (!/^[A-Za-z0-9_-]{20,400}$/.test(text)) return null
        const data: unknown = JSON.parse(fromBase64Url(text))
        if (typeof data !== 'object' || data === null) return null
        const { s, g } = data as { s?: unknown; g?: unknown }
        if (typeof s !== 'number' || !Number.isSafeInteger(s) || s <= 0) return null
        if (typeof g !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(g)) return null
        return { signedAt: s, signature: g as Hex }
    } catch {
        return null
    }
}

export function parseReceiptText(input: string): ReceiptPayload | null {
    const text = input.trim()
    const afterHash = text.includes('#') ? text.slice(text.indexOf('#') + 1) : text
    const code = afterHash.startsWith('r=') ? afterHash.slice(2) : afterHash
    return decodePayload(code)
}

export function receiptFromHash(hash: string): ReceiptPayload | null {
    return hash.startsWith('#r=') ? decodePayload(hash.slice(3)) : null
}

export function receiptLink(origin: string, path: string, payload: ReceiptPayload): string {
    return `${origin}${path}#r=${encodePayload(payload)}`
}

export type ReceiptCheck = 'valid' | 'wrongSignature' | 'expired' | 'future'

export async function checkReceipt(
    payload: ReceiptPayload,
    expected: { pieceId: bigint; amount: bigint; receiver: Address },
    nowSeconds: number,
): Promise<ReceiptCheck> {
    if (payload.signedAt > nowSeconds) return 'future'
    if (nowSeconds > payload.signedAt + RECEIPT_VALIDITY_SECONDS) return 'expired'
    const ok = await verifyTypedData({
        address: expected.receiver,
        domain: receiptDomain(),
        types: RECEIPT_TYPES,
        primaryType: 'Receipt',
        message: { pieceId: expected.pieceId, amount: expected.amount, signedAt: payload.signedAt },
        signature: payload.signature,
    }).catch(() => false)
    
    return ok ? 'valid' : 'wrongSignature'
}