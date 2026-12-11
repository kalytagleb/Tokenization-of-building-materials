import { useTranslation } from 'react-i18next'
import { Section } from '@/shared/ui'
import styles from './HowItWorks.module.css'

const STEPS = ['extraction', 'manufacturing', 'transport', 'installation'] as const

export function HowItWorks() {
  const { t } = useTranslation()

  return (
    <Section id="how" eyebrow={t('how.eyebrow')} title={t('how.title')} lead={t('how.lead')}>
      <ol className={styles.grid}>
        {STEPS.map((step, index) => (
          <li key={step} className={styles.card}>
            <span className={styles.number} aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h3 className={styles.title}>{t(`how.steps.${step}.title`)}</h3>
            <p className={styles.text}>{t(`how.steps.${step}.text`)}</p>
            <p className={styles.who}>{t(`how.steps.${step}.who`)}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}