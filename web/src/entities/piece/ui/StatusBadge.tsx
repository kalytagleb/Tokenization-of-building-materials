import { useTranslation } from "react-i18next";
import type { PieceStatus } from "../model/types";
import styles from './StatusBadge.module.css'

export function StatusBadge({status}: {status: PieceStatus}) {
    const {t} = useTranslation()
    const tone = status === 'installed' ? styles.good : status === 'returned' || status === 'disputed' ? styles.warn : styles.neutral

    return <span className={`${styles.badge} ${tone}`}>{t(`piece.status.${status}`)}</span>
}