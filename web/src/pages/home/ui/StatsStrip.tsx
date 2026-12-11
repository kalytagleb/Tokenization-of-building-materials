import { useTranslation } from 'react-i18next'
import styles from './StatsStrip.module.css'

const STATS = [
  { key: 'batches', value: 1 },
  { key: 'pieces', value: 3 },
  { key: 'installed', value: 2 },
  { key: 'buildings', value: 1 },
  { key: 'indicators', value: 2 },
] as const

export function StatsStrip() {
  const { t } = useTranslation()

  return (
    <section aria-label={t('stats.title')}>
      <dl className={styles.strip}>
        {STATS.map(({ key, value }) => (
          <div key={key} className={styles.item}>
            <dt className={styles.label}>{t(`stats.${key}`, { count: value })}</dt>
            <dd className={styles.value}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.note}>{t('stats.note')}</p>
    </section>
  )
}