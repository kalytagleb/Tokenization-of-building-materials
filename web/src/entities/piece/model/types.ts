export type PieceStatus = 'dispatched' | 'delivered' | 'disputed' | 'accepted' | 'installed' | 'returned' | 'reclaimed'
export type Role = 'miner' | 'manufacturer' | 'certifier' | 'verifier' | 'transporter' | 'builder' | 'warehouse' | 'admin'
export type EventKind = 
    | 'rawMaterialRecorded' 
    | 'batchProposed' 
    | 'certifierApproved' 
    | 'certifierRejected' 
    | 'batchCertified'
    | 'stockAttested'
    | 'environmentalRecorded' 
    | 'environmentalAttested'
    | 'pieceDispatched' 
    | 'deliveryConfirmed'
    | 'deliverySigned'
    | 'transportLogged'
    | 'deliveryAccepted' 
    | 'deliveryAcceptedByTimeout' 
    | 'deliveryDisputed' 
    | 'disputeAccepted'
    | 'disputeReturned'
    | 'disputeExpired'
    | 'pieceReclaimed'
    | 'batchRevoked' 
    | 'pieceInstalled'

export interface PieceEvent {
    kind: EventKind
    role?: Role
    tx: string
    timestamp?: number
    score?: number
    source?: string
}

export interface Attestation {
    tx: string
    sourceHash: string
    timestamp?: number
}

export interface PiecePassport {
    id: number
    batchId: number
    buildingId: number
    units: number
    status: PieceStatus
    locked: boolean
    gwpGramsPerUnit: number | null
    waterLitresPerUnit: number | null
    valuesSource: 'verifier' | 'attested' | null
    attestation: Attestation | null
    events: PieceEvent[]
    historyComplete: boolean
}