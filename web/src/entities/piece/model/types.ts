export type PieceStatus = 'dispatched' | 'delivered' | 'disputed' | 'accepted' | 'installed' | 'returned'
export type Role = 'miner' | 'manufacturer' | 'certifier' | 'verifier' | 'transporter' | 'builder' | 'admin'
export type EventKind = 
    | 'rawMaterialRecorded' 
    | 'batchProposed' 
    | 'certifierApproved' 
    | 'certifierRejected' 
    | 'batchCertified' 
    | 'environmentalRecorded' 
    | 'pieceDispatched' 
    | 'deliveryConfirmed' 
    | 'deliveryAccepted' 
    | 'deliveryAcceptedByTimeout' 
    | 'deliveryDisputed' 
    | 'disputeAccepted'
    | 'disputeReturned'
    | 'batchRevoked' 
    | 'pieceInstalled'

export interface PieceEvent {
    kind: EventKind
    role?: Role
    tx: string
    timestamp?: number
    score?: number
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
    events: PieceEvent[]
    historyComplete: boolean
}