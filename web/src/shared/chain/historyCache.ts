import { CHAIN } from '@/shared/config'
import type { RawLog } from './logs'

export interface HistoryCache {
  token: string 
  toBlock: number
  logs: (Omit<RawLog, 'blockNumber'> & { blockNumber: number; timestamp: number })[]
}

function parse(json: unknown): HistoryCache | null {
  const data = json as Partial<HistoryCache> | null
  if (!data || typeof data.token !== 'string' || typeof data.toBlock !== 'number' || !Array.isArray(data.logs)) return null
  return data as HistoryCache
}

let loading: Promise<HistoryCache | null> | undefined

export function loadHistoryCache(): Promise<HistoryCache | null> {
  loading ??= fetch(`${import.meta.env?.BASE_URL ?? '/'}history/${CHAIN.slug}.json`)
    .then((response) => (response.ok ? response.json() : null))
    .then(parse)
    .catch(() => null) 
  return loading
}

export function cacheFor(cache: HistoryCache | null | undefined, token: string): HistoryCache | null {
  return cache && cache.token.toLowerCase() === token.toLowerCase() ? cache : null
}

export { parse as parseHistoryCache }