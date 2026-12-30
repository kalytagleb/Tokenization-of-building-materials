import { createPublicClient, defineChain, http, type PublicClient } from "viem";
import { sepolia } from "viem/chains";
import { CHAIN, DEFAULT_RPC_URL } from "@/shared/config";

export const appChain = defineChain({
    id: CHAIN.id,
    name: CHAIN.name,
    nativeCurrency: {name: 'Ether', symbol: 'ETH', decimals: 18},
    rpcUrls: {default: {http: [DEFAULT_RPC_URL]}},
    blockExplorers: {default: {name: 'Explorer', url: CHAIN.explorer}},
})

let client: PublicClient | undefined

export function getPublicClient(): PublicClient {
    if (!client) {
        const url = import.meta.env?.VITE_RPC_URL || DEFAULT_RPC_URL
        client = createPublicClient({chain: sepolia, transport: http(url)}) as PublicClient
    }
    return client
}