import { existsSync, readFileSync } from 'node:fs'
import { createPublicClient, http, type PublicClient } from 'viem'
import { sepolia } from 'viem/chains'
import { fetchPiece } from '@/entities/piece/api/fetchPiece'
import { parseHistoryCache } from '@/shared/chain'
import { CHAIN, DEFAULT_RPC_URL, DEPLOYMENT } from '@/shared/config'

const pieceId = Number(process.argv[2] ?? '2')
const url = process.env.RPC_URL ?? DEFAULT_RPC_URL
const client = createPublicClient({ chain: sepolia, transport: http(url) }) as PublicClient

const file = `public/history/${CHAIN.slug}.json`
const cache = existsSync(file) ? parseHistoryCache(JSON.parse(readFileSync(file, 'utf8'))) : null

console.log(`Node: ${url}`)
console.log(`Latest block: ${await client.getBlockNumber()}`)
console.log(cache ? `History file: ${file} (${cache.logs.length} events, up to block ${cache.toBlock})` : `History file: none (${file} not found or broken)`)

const started = Date.now()
const piece = await fetchPiece(client, pieceId, DEPLOYMENT, cache)
const seconds = ((Date.now() - started) / 1000).toFixed(1)

if (!piece) {
  console.log(`Piece ${pieceId}: not found (${seconds} s)`)
} else {
  console.log(`Piece ${piece.id}: ${piece.units} units, status ${piece.status}, locked: ${piece.locked}, batch ${piece.batchId}, building ${piece.buildingId} (${seconds} s)`)
  console.log(`Carbon per unit: ${piece.gwpGramsPerUnit} g CO2e, water per unit: ${piece.waterLitresPerUnit} l`)
  console.log(`History complete: ${piece.historyComplete}`)
  for (const event of piece.events) {
    const time = event.timestamp ? new Date(event.timestamp * 1000).toISOString() : '-'
    console.log(`  ${time}  ${event.kind.padEnd(26)} ${(event.role ?? '-').padEnd(12)} ${event.tx}`)
  }
}