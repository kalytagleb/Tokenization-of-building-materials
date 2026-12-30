import type { PieceStatus } from './types'

export const STATUS_BY_STATE: (PieceStatus | null)[] = [null, 'dispatched', 'delivered', 'accepted', 'installed', 'disputed', 'returned', 'reclaimed']