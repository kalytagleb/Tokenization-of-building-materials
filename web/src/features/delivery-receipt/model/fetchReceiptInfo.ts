import type { Address, PublicClient } from 'viem'
import { buildingsAbi, ledgerAbi, tokenAbi } from '@/shared/chain'
import { CONTRACTS } from '@/shared/config'

export interface ReceiptInfo {
    pieceId: bigint
    state: number 
    transporter: Address
    receiver: Address 
    buildingId: number
    amount: bigint 
}

export async function fetchReceiptInfo(client: PublicClient, pieceId: number): Promise<ReceiptInfo | null> {
  const id = BigInt(pieceId)
  const [transporter, , buildingId, state] = await client.readContract({
      address: CONTRACTS.ledger as Address,
      abi: ledgerAbi,
      functionName: 'pieces',
      args: [id],
  })
  if (state === 0) return null

  const [receiver, amount] = await Promise.all([
    client.readContract({ address: CONTRACTS.buildings as Address, abi: buildingsAbi, functionName: 'ownerOf', args: [buildingId] }),
    client.readContract({ address: CONTRACTS.token as Address, abi: tokenAbi, functionName: 'balanceOf', args: [id] }),
  ])
  return { pieceId: id, state, transporter, receiver, buildingId, amount }
}