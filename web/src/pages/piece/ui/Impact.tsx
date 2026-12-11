import { useTranslation } from 'react-i18next'
import { Section } from '@/shared/ui'
import { formatNumber } from '@/shared/lib'
import { impactOf } from '@/entities/piece'
import type { PiecePassport } from '@/entities/piece'
import styles from './Impact.module.css'

export function Impact({ piece }: { piece: PiecePassport }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const { gwpGrams, waterLitres } = impactOf(piece)
  const units = t('piece.units', { count: piece.units })

  return (
    <Section id="impact" eyebrow={t('piece.impact.eyebrow')} title={t('piece.impact.title')} lead={t('piece.impact.lead')}>
      <div className={styles.cards}>
        <div className={styles.card}>
          <h3 className={styles.label}>{t('piece.impact.carbon')}</h3>
          <p className={styles.value}>{t('piece.impact.carbonValue', { value: formatNumber(gwpGrams / 1_000_000, locale) })}</p>
          <p className={styles.formula}>
            {t('piece.impact.carbonFormula', {
              units,
              perUnit: formatNumber(piece.gwpGramsPerUnit, locale),
              total: formatNumber(gwpGrams, locale),
            })}
          </p>
        </div>
        <div className={styles.card}>
          <h3 className={styles.label}>{t('piece.impact.water')}</h3>
          <p className={styles.value}>{t('piece.impact.waterValue', { value: formatNumber(waterLitres, locale) })}</p>
          <p className={styles.formula}>
            {t('piece.impact.waterFormula', {
              units,
              perUnit: formatNumber(piece.waterLitresPerUnit, locale),
              total: formatNumber(waterLitres, locale),
            })}
          </p>
        </div>
      </div>
      <p className={styles.counted}>
        {piece.status === 'installed'
          ? t('piece.impact.counted', { building: piece.buildingId })
          : t('piece.impact.notCounted')}
      </p>
    </Section>
  )
}