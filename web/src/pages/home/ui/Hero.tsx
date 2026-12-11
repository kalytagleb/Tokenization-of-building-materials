import { useTranslation } from 'react-i18next'
import { CONTRACTS, addressUrl } from '@/shared/config'
import styles from './Hero.module.css'

export function Hero() {
  const { t } = useTranslation()

  return (
    <section className={styles.hero}>
      <p className={styles.eyebrow}>{t('hero.eyebrow')}</p>
      <h1 className={styles.title}>{t('hero.title')}</h1>
      <p className={styles.lead}>{t('hero.lead')}</p>
      <div className={styles.actions}>
        <a className={styles.primary} href="#how">
          {t('hero.primary')}
        </a>
        <a className={styles.secondary} href={addressUrl(CONTRACTS.orchestrator)} target="_blank" rel="noopener noreferrer">
          {t('hero.secondary')}<span className="visually-hidden"> ({t('newTab')})</span>
        </a>
      </div>
    </section>
  )
}