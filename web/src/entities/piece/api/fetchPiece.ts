import { keccak256, stringToBytes, type Address, type Hex, type PublicClient } from 'viem'
import {
  BATCH_EVENTS,
  PIECE_EVENTS,
  collectLogs,
  decode,
  environmentAbi,
  ledgerAbi,
  selectors,
  toNumber,
  tokenAbi,
  topicOf,
  type Entry,
  type HistoryCache,
  type RawLog,
} from '@/shared/chain'
import { DEPLOYMENT, type Deployment } from '@/shared/config'
import { STATUS_BY_STATE } from '../model/status'
import type { EventKind, PieceEvent, PiecePassport, Role } from '../model/types'

const GWP_ID = keccak256(stringToBytes('GWP_TOTAL'))
const WATER_ID = keccak256(stringToBytes('WATER_USE'))

function describe(group: Entry[]): {kind: EventKind; role?: Role; score?: number; source?: string} {
    const byName = (name: string) => group.find((entry) => entry.name === name)

    const attested = byName('MeasurementAttested')
    if (attested) return {kind: 'environmentalAttested', source: attested.args.sourceHash as string}
    if (byName('PieceDelivered') && byName('PieceAccepted')) return { kind: 'deliverySigned', role: 'builder' }
    const certified = byName('BatchCertified')
    if (certified) return {kind: 'batchCertified', role: 'certifier', score: toNumber(certified.args.attestedAmount as bigint)}
    
    const entry = group[0]
    switch (entry.name) {
        case 'RawMaterialRecorded':
            return {kind: 'rawMaterialRecorded', role: 'miner'}
        case 'BatchProposed':
            return {kind: 'batchProposed', role: 'manufacturer'}
        case 'BatchVoted': {
            const approve = entry.args.approve as boolean
            return {kind: approve ? 'certifierApproved' : 'certifierRejected', role: 'certifier', score: toNumber(entry.args.attestedAmount as bigint)}
        }
        case 'BatchRevoked':
            return {kind: 'batchRevoked'}
        case 'StockAttested':
            return {kind: 'stockAttested', role: 'warehouse', score: toNumber(entry.args.quantity as bigint)}
        case 'MeasurementRecorded':
            return {kind: 'environmentalRecorded', role: 'verifier'}
        case 'PieceDispatched':
            return {kind: 'pieceDispatched', role: 'manufacturer'}
        case 'PieceDelivered':
            return {kind: 'deliveryConfirmed', role: 'transporter'}
        case 'PieceAccepted':
            return {kind: 'deliveryAccepted', role: 'builder'}
        case 'PieceDisputed':
            return {kind: 'deliveryDisputed', role: 'builder'}
        case 'PieceDisputeResolved':
            return {kind: entry.args.accepted ? 'disputeAccepted' : 'disputeReturned', role: 'admin'}
        case 'PieceAcceptedByTimeout':
            return {kind: 'deliveryAcceptedByTimeout'}
        case 'PieceInstalled':
            return {kind: 'pieceInstalled', role: 'builder'}
        case 'PieceDisputeExpired':
            return { kind: 'disputeExpired' } 
        case 'PieceReclaimed':
            return { kind: 'pieceReclaimed', role: 'manufacturer' }
        case 'TransportLogged':
            return { kind: 'transportLogged', role: 'transporter' }
        default:
            throw new Error(`Unexpected event ${entry.name}`)
    }
}

async function readHistory(client: PublicClient, deployment: Deployment, pieceId: number, batchId: number, cache: HistoryCache | null): Promise<{events: PieceEvent[]; complete: boolean}> {
    const {contracts} = deployment
    const ledger = contracts.ledger.toLowerCase()
    const environment = contracts.environment.toLowerCase()
    const {logs: all, complete} = await collectLogs(client, deployment, cache)

    const pieceTopic = topicOf(pieceId)
    const batchTopic = topicOf(batchId)
    const pieceEvents = selectors(ledgerAbi, PIECE_EVENTS)
    const batchEvents = selectors(ledgerAbi, BATCH_EVENTS)
    const measurement = selectors(environmentAbi, ['MeasurementRecorded', 'MeasurementAttested'])
    const isLedger = (log: RawLog) => log.address.toLowerCase() === ledger
    const isEnvironment = (log: RawLog) => log.address.toLowerCase() === environment
    const has = (list: Hex[], log: RawLog) => list.includes(log.topics[0].toLowerCase() as Hex)

    const entries: Entry[] = all
      .filter(
        (log: RawLog) =>
          (isLedger(log) && has(pieceEvents, log) && log.topics[1] === pieceTopic) ||
          (isLedger(log) && has(batchEvents, log) && log.topics[1] === batchTopic) ||
          (isEnvironment(log) && has(measurement, log) && log.topics[1] === batchTopic),
      )
      .map((log: RawLog) => decode(log, isEnvironment(log) ? environmentAbi : ledgerAbi))

    const proposed = entries.find((entry) => entry.name === 'BatchProposed')
    if (proposed) {
        const rawTopic = topicOf(proposed.args.rawMaterialId as number)
        const rawMaterial = selectors(ledgerAbi, ['RawMaterialRecorded'])
        entries.push(
          ...all.filter((log: RawLog) => isLedger(log) && has(rawMaterial, log) && log.topics[1] === rawTopic).map((log: RawLog) => decode(log, ledgerAbi)),
        )
    }

    entries.sort((a, b) => Number(a.log.blockNumber - b.log.blockNumber) || a.log.logIndex - b.log.logIndex)

    const groups = new Map<Hex, Entry[]>()
    for (const entry of entries) {
        const group = groups.get(entry.log.transactionHash) ?? []
        group.push(entry)
        groups.set(entry.log.transactionHash, group)
    }

    const times = new Map<bigint, number>()
    for (const entry of entries) if (entry.log.timestamp !== undefined) times.set(entry.log.blockNumber, entry.log.timestamp)
    const unknown = [...new Set(entries.map((entry) => entry.log.blockNumber))].filter((blockNumber) => !times.has(blockNumber))
    await Promise.all(
        unknown.map(async (blockNumber) => {
            const block = await client.getBlock({blockNumber})
            times.set(blockNumber, toNumber(block.timestamp))
        }),
    )

    const events = [...groups.entries()].map(([tx, group]) => ({
        ...describe(group),
        tx,
        timestamp: times.get(group[0].log.blockNumber),
    }))
    return {events, complete}
}

export async function fetchPiece(client: PublicClient, pieceId: number, deployment: Deployment = DEPLOYMENT, cache: HistoryCache | null = null): Promise<PiecePassport | null> {
    const {contracts} = deployment
    const id = BigInt(pieceId)

    const [, batchId, buildingId, state] = await client.readContract({
        address: contracts.ledger as Address,
        abi: ledgerAbi,
        functionName: 'pieces',
        args: [id],
    })
    const status = STATUS_BY_STATE[state]
    if (!status) return null

    const measure = async (indicator: Hex): Promise<number | null> => {
        const [value, , recorded, revoked] = await client.readContract({
            address: contracts.environment as Address,
            abi: environmentAbi,
            functionName: 'measurements',
            args: [batchId, indicator],
        })
        return recorded && !revoked ? toNumber(value) : null
    }
    const [units, locked, gwp, water] = await Promise.all([
        client.readContract({address: contracts.token as Address, abi: tokenAbi, functionName: 'balanceOf', args: [id]}),
        client.readContract({address: contracts.token as Address, abi: tokenAbi, functionName: 'locked', args: [id]}),
        measure(GWP_ID),
        measure(WATER_ID),
    ])

    const {events, complete} = await readHistory(client, deployment, pieceId, batchId, cache)
    const lastWrite = [...events].reverse().find((e) => e.kind === 'environmentalAttested' || e.kind === 'environmentalRecorded')
    const hasValues = gwp !== null || water !== null
    const attestedWrite = hasValues && lastWrite?.kind === 'environmentalAttested' && lastWrite.source ? lastWrite : null

    return {
        id: pieceId,
        batchId,
        buildingId,
        units: toNumber(units),
        status,
        locked,
        gwpGramsPerUnit: gwp,
        waterLitresPerUnit: water,
        valuesSource: !hasValues ? null : attestedWrite ? 'attested' : lastWrite ? 'verifier' : null,
        attestation: attestedWrite 
          ? {tx: attestedWrite.tx, sourceHash: attestedWrite.source!, timestamp: attestedWrite.timestamp}
          : null,
        events,
        historyComplete: complete,
    }
}