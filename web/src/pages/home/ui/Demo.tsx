import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Section } from '@/shared/ui'
import { StatusBadge, listPieces } from '@/entities/piece'
import styles from './Demo.module.css'

const STORIES = { 2: 'ok', 3: 'disputed', 4: 'silent' } as const

export function Demo() {
  const { t } = useTranslation()

  return (
    <Section id="demo" eyebrow={t('demo.eyebrow')} title={t('demo.title')} lead={t('demo.lead')}>
      <ul className={styles.grid}>
        {listPieces().map((piece) => (
          <li key={piece.id} className={styles.card}>
            <StatusBadge status={piece.status} />
            <h3 className={styles.title}>
              <Link className={styles.link} to={`/piece/${piece.id}`}>
                {t('piece.title', { id: piece.id })}
              </Link>
            </h3>
            <p className={styles.units}>{t('piece.units', { count: piece.units })}</p>
            <p className={styles.story}>{t(`demo.story.${STORIES[piece.id as keyof typeof STORIES]}`)}</p>
            <p className={styles.open} aria-hidden="true">
              {t('demo.open')} -
            </p>
          </li>
        ))}
      </ul>
    </Section>
  )
}