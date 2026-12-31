import { decodeEventLog, getEventSelector, numberToHex, pad, type Address, type Hex, type PublicClient } from 'viem'
import type { Deployment } from '@/shared/config'
import { environmentAbi, ledgerAbi } from './abi'
import { cacheFor, type HistoryCache } from './historyCache'
import { fetchLogs, type RawLog } from './logs'

export function toNumber(value: bigint): number {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`Value ${value} is too big for a safe number`)
    return Number(value)
}

export function topicOf(id: number | bigint): Hex {
    return pad(numberToHex(id), {size: 32})
}

export function selectors(abi: readonly unknown[], names: string[]): Hex[] {
    return names.map((name) => {
        const item = (abi as {type: string; name?: string}[]).find((entry) => entry.type === 'event' && entry.name === name)
        if (!item) throw new Error(`Event ${name} is not in the ABI`)
        return getEventSelector(item as Parameters<typeof getEventSelector>[0])
    })
}

export const PIECE_EVENTS = ['PieceDispatched', 'PieceDelivered', 'PieceAccepted', 'PieceDisputed', 'PieceDisputeResolved', 'PieceAcceptedByTimeout', 'PieceInstalled', 'PieceDisputeExpired', 'PieceReclaimed', 'TransportLogged']
export const BATCH_EVENTS = ['BatchProposed', 'BatchVoted', 'BatchCertified', 'BatchRejected', 'BatchRevoked', 'StockAttested']
export const LEDGER_EVENTS = [...PIECE_EVENTS, ...BATCH_EVENTS, 'RawMaterialRecorded']
export const ENVIRONMENT_EVENTS = ['IndicatorDefined', 'MeasurementRecorded', 'MeasurementAttested']

export interface Entry {
    log: RawLog
    name: string
    args: Record<string, unknown>
}

export function decode(log: RawLog, abi: typeof ledgerAbi | typeof environmentAbi): Entry {
    const decoded = decodeEventLog({abi, data: log.data, topics: log.topics}) as {eventName: string, args: Record<string, unknown>}
    return {log, name: decoded.eventName, args: decoded.args}
}

export async function collectLogs(
    client: PublicClient,
    deployment: Deployment,
    cache: HistoryCache | null,
): Promise<{logs: RawLog[]; complete: boolean}> {
    const {contracts, fromBlock} = deployment
    const saved = cacheFor(cache, contracts.token)

    const from = saved ? BigInt(saved.toBlock) + 1n : fromBlock
    let fresh: RawLog[] = []
    let complete = true

    try {
        const [ledgerLogs, envLogs] = await Promise.all([
            fetchLogs(client, {address: contracts.ledger as Address, fromBlock: from, topics: [selectors(ledgerAbi, LEDGER_EVENTS)]}),
            fetchLogs(client, {address: contracts.environment as Address, fromBlock: from, topics: [selectors(environmentAbi, ['MeasurementRecorded'])]}),
        ])
        fresh = [...ledgerLogs, ...envLogs]
    } catch (error) {
        if (!saved) throw error
        complete = false
        console.warn('Could not read the newest events from the node, showing the saved history only.', error)
    }

    const all = new Map<string, RawLog>()
    for (const log of [...(saved?.logs.map((log) => ({...log, blockNumber: BigInt(log.blockNumber)})) ?? []), ...fresh]) {
        all.set(`${log.transactionHash}:${log.logIndex}`, log)
    }
    return { logs: [...all.values()], complete }
}