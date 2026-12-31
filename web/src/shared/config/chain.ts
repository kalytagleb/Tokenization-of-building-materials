export const CHAIN = {
    id: 11155111,
    slug: 'sepolia',
    name: 'Sepolia',
    explorer: 'https://sepolia.etherscan.io',
} as const

export const CONTRACTS = {
    registry: '0x6DeA0f20f837fB59a694b1549B11029631c68Ba6',
    token: '0x6e9685d5dd1cd9C63C06b185ee1e8C6E64b5fDaf',
    ledger: '0xcD907A65bd46339ea83852b9603641e7e4926485',
    buildings: '0xc6cEfb0201E71709cd2dd1b960bac264DCE3c165',
    environment: '0x89D073a35DC435AB91AFE617316935de6956A5A2',
    orchestrator: '0x046B31f0c4Bf6dF4049786c9c795EB159082A927',
    receipts: '0x81Df928BA1140Ac3BC117a1848aBfDA345212658',
    webProof: '0x28A9163935df1Ff7b1b37AD03eF9dB227a4AaE06'
} as const

export interface Deployment {
    contracts: { [K in keyof typeof CONTRACTS]: `0x${string}` }
    fromBlock: bigint
}

export const RECEIPTS_AVAILABLE = String(CONTRACTS.receipts).toLowerCase() !== '0x0000000000000000000000000000000000000000'

export const DEPLOYMENT: Deployment = {
    contracts: CONTRACTS,
    fromBlock: 12446108n,
}

export const DEFAULT_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com'

export function addressUrl(address: string): string {
    return `${CHAIN.explorer}/address/${address}`
}

export function txUrl(hash: string): string {
    return `${CHAIN.explorer}/tx/${hash}`
}