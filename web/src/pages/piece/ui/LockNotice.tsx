import { useTranslation } from 'react-i18next'
import type { PiecePassport } from '@/entities/piece'
import styles from './LockNotice.module.css'

export function LockNotice({ piece }: { piece: PiecePassport }) {
  const { t } = useTranslation()

  const kind = piece.locked ? 'installed' : piece.status === 'returned' || piece.status === 'reclaimed' ? 'returned' : 'pending'

  return (
    <div className={`${styles.notice} ${piece.locked ? styles.locked : ''}`}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d={piece.locked ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.5-2'} />
      </svg>
      <div>
        <h2 className={styles.title}>{t(`piece.lock.${kind}Title`, { building: piece.buildingId })}</h2>
        <p className={styles.text}>{t(`piece.lock.${kind}Text`)}</p>
      </div>
    </div>
  )
}