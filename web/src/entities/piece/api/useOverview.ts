import { useQuery } from '@tanstack/react-query'
import { CHAIN, CONTRACTS, DEPLOYMENT } from '@/shared/config'

export function useOverview() {
  return useQuery({
    queryKey: ['overview', CHAIN.id, CONTRACTS.token],
    queryFn: async () => {
      const [{fetchOverview}, {getPublicClient, loadHistoryCache}] = await Promise.all([import('./fetchOverview'), import('@/shared/chain')])
      return fetchOverview(getPublicClient(), DEPLOYMENT, await loadHistoryCache())
    },
    staleTime: 30_000,
    retry: 2,
  })
}