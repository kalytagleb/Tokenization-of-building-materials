import type { Address, PublicClient } from 'viem'
import {
  buildingsAbi,
  collectLogs,
  decode,
  environmentAbi,
  ledgerAbi,
  toNumber,
  tokenAbi,
  type HistoryCache,
} from '@/shared/chain'
import { DEPLOYMENT, type Deployment } from '@/shared/config'
import { STATUS_BY_STATE } from '../model/status'
import type { PieceStatus } from '../model/types'

const BATCH_CERTIFIED = 2

export interface PieceSummary {
  id: number
  units: number
  status: PieceStatus
  acceptedByTimeout: boolean 
}

export interface Overview {
  certifiedBatches: number
  buildings: number
  indicators: number
  pieces: PieceSummary[] 
  installed: number
  historyComplete: boolean 
}

export async function fetchOverview(
  client: PublicClient,
  deployment: Deployment = DEPLOYMENT,
  cache: HistoryCache | null = null,
): Promise<Overview> {
  const { contracts } = deployment
  const ledger = contracts.ledger as Address
  const environment = contracts.environment as Address

  const [{ logs, complete }, lastBatch, lastBuilding] = await Promise.all([
    collectLogs(client, deployment, cache),
    client.readContract({ address: ledger, abi: ledgerAbi, functionName: 'lastBatchId' }),
    client.readContract({ address: contracts.buildings as Address, abi: buildingsAbi, functionName: 'lastBuildingId' }),
  ])

  const pieceIds: number[] = []
  const timeoutIds = new Set<number>()
  let indicators = 0
  const sorted = [...logs].sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex)
  for (const log of sorted) {
    const isLedger = log.address.toLowerCase() === ledger.toLowerCase()
    const isEnvironment = log.address.toLowerCase() === environment.toLowerCase()
    if (!isLedger && !isEnvironment) continue
    const entry = decode(log, isLedger ? ledgerAbi : environmentAbi)
    if (entry.name === 'PieceDispatched') pieceIds.push(toNumber(entry.args.pieceId as bigint))
    if (entry.name === 'PieceAcceptedByTimeout') timeoutIds.add(toNumber(entry.args.pieceId as bigint))
    if (entry.name === 'IndicatorDefined') indicators += 1
  }

  const batchIds = Array.from({ length: lastBatch }, (_, index) => index + 1)
  const [batchRecords, pieceRecords, pieceUnits] = await Promise.all([
    Promise.all(batchIds.map((id) => client.readContract({ address: ledger, abi: ledgerAbi, functionName: 'batches', args: [id] }))),
    Promise.all(pieceIds.map((id) => client.readContract({ address: ledger, abi: ledgerAbi, functionName: 'pieces', args: [BigInt(id)] }))),
    Promise.all(pieceIds.map((id) => client.readContract({ address: contracts.token as Address, abi: tokenAbi, functionName: 'balanceOf', args: [BigInt(id)] }))),
  ])

  const pieces: PieceSummary[] = []
  pieceIds.forEach((id, index) => {
    const status = STATUS_BY_STATE[pieceRecords[index][3]]
    if (!status) return
    pieces.push({ id, units: toNumber(pieceUnits[index]), status, acceptedByTimeout: timeoutIds.has(id) })
  })

  return {
    certifiedBatches: batchRecords.filter((batch) => batch[2] === BATCH_CERTIFIED).length,
    buildings: lastBuilding,
    indicators,
    pieces,
    installed: pieces.filter((piece) => piece.status === 'installed').length,
    historyComplete: complete,
  }
}