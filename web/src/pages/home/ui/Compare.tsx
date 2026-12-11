import { useTranslation } from 'react-i18next'
import { Section } from '@/shared/ui'
import styles from './Compare.module.css'

const ROWS = ['forgery', 'checking', 'lifetime'] as const

export function Compare() {
  const { t } = useTranslation()

  return (
    <Section id="compare" eyebrow={t('compare.eyebrow')} title={t('compare.title')}>
      <div className={styles.columns}>
        <div className={styles.column}>
          <h3 className={styles.heading}>{t('compare.todayTitle')}</h3>
          <ul className={styles.list}>
            {ROWS.map((row) => (
              <li key={row}>{t(`compare.rows.${row}.today`)}</li>
            ))}
          </ul>
        </div>
        <div className={`${styles.column} ${styles.highlight}`}>
          <h3 className={styles.heading}>{t('compare.nowTitle')}</h3>
          <ul className={styles.list}>
            {ROWS.map((row) => (
              <li key={row}>{t(`compare.rows.${row}.now`)}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className={styles.limits}>{t('compare.limits')}</p>
    </Section>
  )
}