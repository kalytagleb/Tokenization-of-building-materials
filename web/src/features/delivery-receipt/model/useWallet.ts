import { useCallback, useEffect, useState } from 'react'
import type { Address, EIP1193Provider } from 'viem'
import { getAddress } from 'viem'
import { CHAIN } from '@/shared/config'
import { connectAccount, getInjectedProvider, switchToOurChain, walletChainId, type WalletProblem, explainError } from './wallet'

export interface WalletState {
    provider: EIP1193Provider | null 
    account: Address | null
    rightNetwork: boolean
    busy: boolean
    problem: WalletProblem | null
    connect: () => Promise<void>
}

export function useWallet(): WalletState {
    const [provider] = useState(() => getInjectedProvider())
    const [account, setAccount] = useState<Address | null>(null)
    const [chainId, setChainId] = useState<number | null>(null)
    const [busy, setBusy] = useState(false)
    const [problem, setProblem] = useState<WalletProblem | null>(null)

    useEffect(() => {
        if (!provider?.on) return
        const onAccounts = (accounts: unknown) => {
            const first = Array.isArray(accounts) ? (accounts[0] as string | undefined) : undefined
            setAccount(first ? getAddress(first) : null)
        }
        const onChain = (id: unknown) => setChainId(Number(BigInt(String(id))))
        provider.on('accountsChanged', onAccounts)
        provider.on('chainChanged', onChain)
        return () => {
            provider.removeListener?.('accountsChanged', onAccounts)
            provider.removeListener?.('chainChanged', onChain)
        }
    }, [provider])

    const connect = useCallback(async() => {
        if (!provider) return
        setBusy(true)
        setProblem(null)
        try {
            setAccount(await connectAccount(provider))
            let id = await walletChainId(provider)
            if (id !== CHAIN.id) {
                await switchToOurChain(provider)
                id = await walletChainId(provider)
            }
            setChainId(id)
        } catch (error) {
            setProblem(explainError(error))
        } finally {
            setBusy(false)
        }
    }, [provider])

    return { provider, account, rightNetwork: chainId === CHAIN.id, busy, problem, connect }
}