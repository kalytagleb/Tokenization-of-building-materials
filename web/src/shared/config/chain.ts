export const CHAIN = {
    id: 11155111,
    slug: 'sepolia',
    name: 'Sepolia',
    explorer: 'https://sepolia.etherscan.io',
} as const

export const CONTRACTS = {
    registry: '0x03A21aD1961c0d7AE248c428d64A3c5D959938B1',
    token: '0x014Ff02234432E311Ab6603593143fddA2D08BcB',
    ledger: '0x1Fd0a6c919Aa0163fd222D7B71Cdf7eA69251F89',
    buildings: '0x2826f04276f3c5E8eCC332DB24A77964521bDFE0',
    environment: '0xDd805f95Aa4719429d1f2d18471C29Daa7736d73',
    orchestrator: '0xB8759AFD2D7b39226E53286A672cc7c01dDe7666',
    receipts: '0x0000000000000000000000000000000000000000',
} as const

export interface Deployment {
    contracts: { [K in keyof typeof CONTRACTS]: `0x${string}` }
    fromBlock: bigint
}

export const RECEIPTS_AVAILABLE = String(CONTRACTS.receipts).toLowerCase() !== '0x0000000000000000000000000000000000000000'

export const DEPLOYMENT: Deployment = {
    contracts: CONTRACTS,
    fromBlock: 12295935n,
}

export const DEFAULT_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com'

export function addressUrl(address: string): string {
    return `${CHAIN.explorer}/address/${address}`
}

export function txUrl(hash: string): string {
    return `${CHAIN.explorer}/tx/${hash}`
}