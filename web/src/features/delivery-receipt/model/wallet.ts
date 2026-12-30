import {
  BaseError,
  ContractFunctionRevertedError,
  createWalletClient,
  custom,
  getAddress,
  numberToHex,
  UserRejectedRequestError,
  type Address,
  type EIP1193Provider,
  type Hash,
  type Hex,
} from 'viem'
import { appChain, getPublicClient, orchestratorAbi } from '@/shared/chain'
import { CHAIN, CONTRACTS } from '@/shared/config'
import { RECEIPT_TYPES, receiptDomain, type ReceiptMessage, type ReceiptPayload } from './receipt'

export function getInjectedProvider(): EIP1193Provider | null {
    const provider = (globalThis as { ethereum?: EIP1193Provider }).ethereum
    return provider && typeof provider.request === 'function' ? provider : null
}

export async function connectAccount(provider: EIP1193Provider): Promise<Address> {
    const accounts = (await provider.request({method: 'eth_requestAccounts'})) as string[]
    if (!accounts?.length) throw new Error('no-account')
    return getAddress(accounts[0])
}

export async function walletChainId(provider: EIP1193Provider): Promise<number> {
    return Number(BigInt((await provider.request({method: 'eth_chainId'})) as string))
}

export async function switchToOurChain(provider: EIP1193Provider): Promise<void> {
    await provider.request({method: 'wallet_switchEthereumChain', params: [{chainId: numberToHex(CHAIN.id)}]})
}

function walletClientFor(provider: EIP1193Provider, account: Address) {
    return createWalletClient({account, chain: appChain, transport: custom(provider)})
}

export async function signReceipt(provider: EIP1193Provider, account: Address, message: ReceiptMessage): Promise<Hex> {
    return walletClientFor(provider, account).signTypedData({
        account,
        domain: receiptDomain(),
        types: RECEIPT_TYPES,
        primaryType: 'Receipt',
        message,
    })
}

export async function submitReceipt(
    provider: EIP1193Provider,
    account: Address,
    pieceId: bigint,
    payload: ReceiptPayload,
): Promise<Hash> {
    const publicClient = getPublicClient()
    const {request} = await publicClient.simulateContract({
        account,
        address: CONTRACTS.orchestrator as Address,
        abi: orchestratorAbi,
        functionName: 'confirmDeliveryWithReceipt',
        args: [pieceId, payload.signedAt, payload.signature],
    })
    return walletClientFor(provider, account).writeContract(request)
}

export async function waitForTransaction(hash: Hash): Promise<boolean> {
    const receipt = await getPublicClient().waitForTransactionReceipt({hash})
    return receipt.status === 'success'
}

export type WalletProblem = 
    | 'rejected'
    | 'notTransporter'
    | 'notOnTheRoad'
    | 'badSignature'
    | 'expired'
    | 'future'
    | 'missingRole'
    | 'batchFrozen'
    | 'unknown'

export function explainError(error: unknown): WalletProblem {
    if (error instanceof BaseError) {
        if (error.walk((e) => e instanceof UserRejectedRequestError || (e as { code?: number }).code === 4001)) return 'rejected'
        const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
        if (reverted instanceof ContractFunctionRevertedError) {
            switch (reverted.data?.errorName) {
                case 'NotAssignedTransporter':
                    return 'notTransporter'
                case 'MissingRole':
                    return 'missingRole'
                case 'WrongPieceState':
                    return 'notOnTheRoad'
                case 'WrongBatchState':
                    return 'batchFrozen'
                case 'InvalidReceiptSignature':
                    return 'badSignature'
                case 'ReceiptExpired':
                    return 'expired'
                case 'ReceiptFromTheFuture':
                    return 'future'
            }
        }
    }
    if ((error as {code?: number})?.code === 4001) return 'rejected'
    return 'unknown'
}