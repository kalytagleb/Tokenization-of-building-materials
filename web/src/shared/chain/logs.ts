import type { Address, Hex, PublicClient } from "viem";
import { numberToHex } from "viem";

export interface RawLog {
    address: Address
    data: Hex
    topics: [Hex, ...Hex[]]
    blockNumber: bigint
    logIndex: number
    transactionHash: Hex
    timestamp?: number
}

function isPruned(error: unknown): boolean {
  const text = `${(error as Error)?.message ?? ''} ${(error as { details?: string })?.details ?? ''}`
  return /pruned|history unavailable|4444/i.test(text)
}

const MIN_SPAN = 500n

let knownLimit: bigint | undefined

interface LogsQuery {
    address: Address
    topics: (Hex | Hex[] | null)[]
    fromBlock: bigint
}

export async function fetchLogs(client: PublicClient, query: LogsQuery): Promise<RawLog[]> {
    const latest = await client.getBlockNumber()

    async function range(from: bigint, to: bigint): Promise<RawLog[]> {
        if (knownLimit !== undefined && to - from > knownLimit) return halves(from, to)
        try {
            const logs = await client.request({
                method: 'eth_getLogs',
                params: [{address: query.address, topics: query.topics, fromBlock: numberToHex(from), toBlock: numberToHex(to)}],
            })
            return logs.map((log) => ({
                address: log.address,
                data: log.data,
                topics: log.topics as [Hex, ...Hex[]],
                blockNumber: BigInt(log.blockNumber ?? 0),
                logIndex: Number(log.logIndex ?? 0),
                transactionHash: log.transactionHash as Hex,
            }))
        } catch (error) {
            if (isPruned(error) || to - from < MIN_SPAN) throw error

            knownLimit = knownLimit === undefined ? (to - from) / 2n : knownLimit < (to - from) / 2n ? knownLimit : (to - from) / 2n
            return halves(from, to)
        }
    }

    async function halves(from: bigint, to: bigint): Promise<RawLog[]> {
        const middle = (from + to) / 2n
        const left = await range(from, middle)
        const right = await range(middle + 1n, to)
        return [...left, ...right]
    }

    if (latest < query.fromBlock) return []
    return range(query.fromBlock, latest)
}