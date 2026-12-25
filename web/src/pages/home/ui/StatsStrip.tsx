import { useTranslation } from 'react-i18next'
import styles from './StatsStrip.module.css'
import { useOverview } from '@/entities/piece'

export function StatsStrip() {
  const { t } = useTranslation()
  const overview = useOverview()
  const data = overview.data

  const stats = [
    { key: 'batches', value: data?.certifiedBatches },
    { key: 'pieces', value: data?.pieces.length },
    { key: 'installed', value: data?.installed },
    { key: 'buildings', value: data?.buildings },
    { key: 'indicators', value: data?.indicators },
  ] as const

  return (
    <section aria-label={t('stats.title')} aria-busy={overview.isPending}>
      <dl className={styles.strip}>
        {stats.map(({ key, value }) => (
          <div key={key} className={styles.item}>
            <dt className={styles.label}>{t(`stats.${key}`, { count: value ?? 2 })}</dt>
            <dd className={styles.value}>{value ?? '-'}</dd>
          </div>
        ))}
      </dl>
      {overview.isError && (
        <p className={styles.note} role="status">
          {t('stats.error')}
        </p>
      )}
      {data && !data.historyComplete && (
        <p className={styles.note} role="status">
          {t('stats.incomplete')}
        </p>
      )}
      {data?.historyComplete && <p className={styles.note}>{t('stats.note')}</p>}
    </section>
  )
}