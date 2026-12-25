import { createPublicClient, http, type PublicClient } from "viem";
import { sepolia } from "viem/chains";
import { DEFAULT_RPC_URL } from "@/shared/config";

let client: PublicClient | undefined

export function getPublicClient(): PublicClient {
    if (!client) {
        const url = import.meta.env?.VITE_RPC_URL || DEFAULT_RPC_URL
        client = createPublicClient({chain: sepolia, transport: http(url)}) as PublicClient
    }
    return client
}