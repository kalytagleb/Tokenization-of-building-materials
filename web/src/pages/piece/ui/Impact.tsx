import { useTranslation } from 'react-i18next'
import { Section } from '@/shared/ui'
import { formatNumber, shortHash } from '@/shared/lib'
import { impactOf } from '@/entities/piece'
import type { PiecePassport } from '@/entities/piece'
import styles from './Impact.module.css'
import { txUrl } from '@/shared/config'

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

function ValuesSource({piece}: {piece: PiecePassport}) {
  const {t} = useTranslation()

  if (piece.valuesSource === 'attested' && piece.attestation) {
    return (
      <aside className={styles.source} aria-label={t('piece.impact.source.attestedTitle')}>
        <h3 className={styles.sourceTitle}>
          <span aria-hidden="true">✓ </span>
          {t('piece.impact.source.attestedTitle')}
        </h3>
        <p className={styles.sourceText}>{t('piece.impact.source.attestedText')}</p>
        <p className={styles.sourceLimit}>{t('piece.impact.source.attestedLimit')}</p>
        <p className={styles.sourceMeta}>
          {t('piece.impact.source.fingerprint')}: <code>{shortHash(piece.attestation.sourceHash)}</code> · {t('piece.impact.source.tx')}:{' '}
          <a href={txUrl(piece.attestation.tx)} target="_blank" rel="noopener noreferrer">
            <code>{shortHash(piece.attestation.tx)}</code> ↗
            <span className="visually-hidden"> ({t('piece.history.viewTx')}, {t('newTab')})</span>
          </a>
        </p>
      </aside>
    )
  }
  if (piece.valuesSource === 'verifier') {
    return <p className={styles.counted}>{t('piece.impact.source.verifier')}</p>
  }
  return null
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
      <ValuesSource piece={piece} />
      <p className={styles.counted}>
        {piece.status === 'installed'
          ? t('piece.impact.counted', { building: piece.buildingId })
          : t('piece.impact.notCounted')}
      </p>
    </Section>
  )
}