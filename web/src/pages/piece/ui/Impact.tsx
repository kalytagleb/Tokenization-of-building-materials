import { useTranslation } from 'react-i18next'
import { Section } from '@/shared/ui'
import { formatNumber } from '@/shared/lib'
import { impactOf } from '@/entities/piece'
import type { PiecePassport } from '@/entities/piece'
import styles from './Impact.module.css'

interface CardProps {
  label: string
  value: string | null
  formula: string | null
}

function ImpactCard({label, value, formula}: CardProps) {
  const {t} = useTranslation()

  return (
    <div className={styles.card}>
      <h3 className={styles.label}>{label}</h3>
      <p className={value ? styles.value : styles.none}>{value ?? t('piece.impact.none')}</p>
      {formula && <p className={styles.formula}>{formula}</p>}
    </div>
  )
}

export function Impact({ piece }: { piece: PiecePassport }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const { gwpGrams, waterLitres } = impactOf(piece)
  const units = t('piece.units', { count: piece.units })

  return (
    <Section id="impact" eyebrow={t('piece.impact.eyebrow')} title={t('piece.impact.title')} lead={t('piece.impact.lead')}>
      <div className={styles.cards}>
        <ImpactCard 
          label={t('piece.impact.carbon')}
          value={gwpGrams === null ? null : t('piece.impact.carbonValue', {value: formatNumber(gwpGrams / 1_000_000, locale)})}
          formula={
            gwpGrams === null || piece.gwpGramsPerUnit === null
              ? null
              : t('piece.impact.carbonFormula', {
                units,
                perUnit: formatNumber(piece.gwpGramsPerUnit, locale),
                total: formatNumber(gwpGrams, locale),
              }) 
          }
        />
        <ImpactCard 
          label={t('piece.impact.water')}
          value={waterLitres === null ? null : t('piece.impact.waterValue', {value: formatNumber(waterLitres, locale)})}
          formula={
            waterLitres === null || piece.waterLitresPerUnit === null
              ? null
              : t('piece.impact.waterFormula', {
                units,
                perUnit: formatNumber(piece.waterLitresPerUnit, locale),
                total: formatNumber(waterLitres, locale),
              }) 
          }
        />
      </div>
      <p className={styles.counted}>
        {piece.status === 'installed'
          ? t('piece.impact.counted', { building: piece.buildingId })
          : t('piece.impact.notCounted')}
      </p>
    </Section>
  )
}