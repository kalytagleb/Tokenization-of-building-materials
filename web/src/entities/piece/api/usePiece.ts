import { useQuery } from '@tanstack/react-query'
import { CHAIN, CONTRACTS, DEPLOYMENT } from '@/shared/config'

export function usePiece(pieceId: number | null) {
  return useQuery({
    queryKey: ['piece', CHAIN.id, CONTRACTS.token, pieceId],
    queryFn: async () => {
      const [{fetchPiece}, {getPublicClient, loadHistoryCache}] = await Promise.all([import('./fetchPiece'), import('@/shared/chain')])
      return fetchPiece(getPublicClient(), pieceId as number, DEPLOYMENT, await loadHistoryCache())
    },
    enabled: pieceId !== null, 
    staleTime: 30_000, 
    retry: 2, 
  })
}