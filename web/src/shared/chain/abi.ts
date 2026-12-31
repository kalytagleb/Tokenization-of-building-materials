import { parseAbi } from "viem";

export const tokenAbi = parseAbi([
    'function balanceOf(uint256 tokenId) view returns (uint256)',
    'function locked(uint256 tokenId) view returns (bool)',
])

export const ledgerAbi = parseAbi([
    'function lastBatchId() view returns (uint32)',
    'function batches(uint32 batchId) view returns (address manufacturer, uint48 validUntil, uint8 state, uint8 approvals, uint8 rejections, uint96 claimedAmount, uint96 attestedAmount, uint64 mainTokenId)',
    'function pieces(uint256 pieceId) view returns (address transporter, uint32 batchId, uint32 buildingId, uint8 state, uint48 deliveredAt)',

    'event RawMaterialRecorded(uint32 indexed rawMaterialId, address indexed miner, bytes32 documentHash)',
    'event BatchProposed(uint32 indexed batchId, address indexed manufacturer, uint32 rawMaterialId, uint96 claimedAmount, bytes32 documentHash)',
    'event BatchVoted(uint32 indexed batchId, address indexed certifier, bool approve, uint96 attestedAmount, uint48 validUntil, bytes32 reportHash)',
    'event BatchCertified(uint32 indexed batchId, uint96 attestedAmount, uint48 validUntil)',
    'event BatchRejected(uint32 indexed batchId)',
    'event BatchRevoked(uint32 indexed batchId, address indexed actor, bytes32 reasonHash)',
    'event StockAttested(uint32 indexed batchId, address indexed warehouse, uint96 quantity, uint48 validUntil, bytes32 evidenceHash)',

    'event PieceDispatched(uint256 indexed pieceId, uint32 indexed batchId, uint32 indexed buildingId, address transporter, uint96 amount, address actor)',
    'event PieceDelivered(uint256 indexed pieceId, address indexed actor, bytes32 evidenceHash)',
    'event PieceAccepted(uint256 indexed pieceId, address indexed actor, bytes32 evidenceHash)',
    'event PieceDisputed(uint256 indexed pieceId, address indexed actor, bytes32 reasonHash)',
    'event PieceDisputeResolved(uint256 indexed pieceId, address indexed actor, bool accepted, bytes32 reasonHash)',
    'event PieceAcceptedByTimeout(uint256 indexed pieceId, address indexed actor)',
    'event PieceDisputeExpired(uint256 indexed pieceId, address indexed actor)',
    'event PieceReclaimed(uint256 indexed pieceId, address indexed actor)',
    'event TransportLogged(uint256 indexed pieceId, address indexed actor, bytes32 dataHash, uint48 loggedAt)',
    'event PieceInstalled(uint256 indexed pieceId, uint32 indexed batchId, uint32 indexed buildingId, address actor, bytes32 evidenceHash)',
])

export const orchestratorAbi = parseAbi([
    'function confirmDeliveryWithReceipt(uint256 pieceId, uint48 signedAt, bytes signature)',
    'error MissingRole(bytes32 role, address account)',
    'error NotAssignedTransporter(uint256 pieceId, address caller)',
    'error WrongPieceState(uint256 pieceId, uint8 actual)',
    'error WrongBatchState(uint32 batchId, uint8 actual)',
    'error InvalidReceiptSignature(address expectedSigner)',
    'error ReceiptExpired(uint48 signedAt, uint48 validUntil)',
    'error ReceiptFromTheFuture(uint48 signedAt)',
])

export const buildingsAbi = parseAbi([
    'function ownerOf(uint32 buildingId) view returns (address)',
    'function lastBuildingId() view returns (uint32)'
])

export const environmentAbi = parseAbi([
    'function measurements(uint32 batchId, bytes32 indicatorId) view returns (uint128 value, uint48 validUntil, bool recorded, bool revoked)',
    'event IndicatorDefined(bytes32 indexed indicatorId, bytes32 unit, string name)',
    'event MeasurementRecorded(uint32 indexed batchId, bytes32 indexed indicatorId, uint128 value, uint48 validUntil, address verifier, bytes32 evidenceHash)',
    'event MeasurementAttested(uint32 indexed batchId, bytes32 sourceHash, uint48 issuedAt, bytes32 digest)',
])