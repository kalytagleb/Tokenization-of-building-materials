import type { PieceEvent, PiecePassport } from '../model/types'

const batchHistory: PieceEvent[] = [
    { kind: 'rawMaterialRecorded', role: 'miner', tx: '0x9bbd5dd49a72443a5abe93d5ab695cbeff801a8e8275447020111fd734eeb9d2' },
    { kind: 'batchProposed', role: 'manufacturer', tx: '0x23801d45b915910a628c805cd0288719a13652ff8cf17527d2e745e27560e114' },
    { kind: 'certifierApproved', role: 'certifier', score: 95, tx: '0x0105631661c55833e36aa045ce8c797d9eda14bfd4770fdb53c2734c4681f8ef' },
    { kind: 'certifierRejected', role: 'certifier', tx: '0x88b0c6d8147aa2fd9b6b7fe276f425888c2c74bd012d96f8d31c33b175f1a47c' },
    { kind: 'batchCertified', role: 'certifier', score: 90, tx: '0x12f5673650d3a17f0bd00df84aea9738b1092ab7e064740aa0d7bae63b52fd9d' },
    { kind: 'environmentalRecorded', role: 'verifier', tx: '0xc7295feecec66c7a018bf3e634d24dab7c4a809ad07ac8359548a77f451fe631' },
]

const common = {
    batchId: 1,
    buildingId: 1,
    gwpGramsPerUnit: 120000,
    waterLitresPerUnit: 300,
} as const

const pieces: PiecePassport[] = [
    {
        ...common,
        id: 2,
        units: 40,
        status: 'installed',
        locked: true,
        events: [
            ...batchHistory,
            { kind: 'pieceDispatched', role: 'manufacturer', tx: '0xfcda64c001adbb7b06cc55e94cb9a5aaec6bdfadcbcd45df81dd69cef7dff88e' },
            { kind: 'deliveryConfirmed', role: 'transporter', tx: '0x4c7661d388962def22f1a4f645385928bba2e774cd5e7dc0cb1c4332f05280a8' },
            { kind: 'deliveryAccepted', role: 'builder', tx: '0x61b6a47555e59c1562330798b507a9c3f9e91ae1517cb4d7f163f7506b4877c7' },
            { kind: 'pieceInstalled', role: 'builder', tx: '0x3156bb3fa188cf3d4c008a8cdc0f26d66c5258a81622e54c4c78f5fcce7e4a76' },
        ],
    },
    {
        ...common,
        id: 3,
        units: 30,
        status: 'returned',
        locked: false,
        events: [
            ...batchHistory,
            { kind: 'pieceDispatched', role: 'manufacturer', tx: '0x48c8bf03d534b927eb41ea223346084049e81a05dc4e4fdaed49b1624a9d253d' },
            { kind: 'deliveryConfirmed', role: 'transporter', tx: '0xd90252d5c1850390818d6de35a2b2c995e992589489f00de49383337c13ecd10' },
            { kind: 'deliveryDisputed', role: 'builder', tx: '0x274c65520bbefdf98d7c7003a1fe8c114ca39b55f15a92d01b8f1fad545ca712' },
            { kind: 'disputeReturned', role: 'admin', tx: '0x82251c77b32e3992f3eb4dc891c965e7ef9d7f340dfc78a13ecaad4ef47f0fee' },
        ],
    },
    {
        ...common,
        id: 4,
        units: 20,
        status: 'installed',
        locked: true,
        events: [
            ...batchHistory,
            { kind: 'pieceDispatched', role: 'manufacturer', tx: '0xcd605208bc64f7233398fa0a6f5f73fd4a2466c153f8ab3a506a053ec1609000' },
            { kind: 'deliveryConfirmed', role: 'transporter', tx: '0x1879bb6bb6854f9512e69e1dd6e17a16a13e75dd5739e0558f1434fe92f48860' },
            { kind: 'deliveryAcceptedByTimeout', role: 'manufacturer', tx: '0x1f9b2da8fa89cfa2a6f000f8b84b4a2e2983d8a8af72e16dbb92ca09bec82714' },
            { kind: 'pieceInstalled', role: 'builder', tx: '0x6a37c82a8376fcd76e5465e9744b189debc95fffbf70009f3d50b8bb30879f10' },
        ],
    },
]

export function getPiece(id: number): PiecePassport | undefined {
    return pieces.find((piece) => piece.id === id)
}

export function listPieces(): PiecePassport[] {
    return pieces
}