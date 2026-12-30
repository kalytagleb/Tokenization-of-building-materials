import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Section } from '@/shared/ui'
import { StatusBadge, useOverview, piecePath, type PieceSummary } from '@/entities/piece'
import styles from './Demo.module.css'

function storyOf(piece: PieceSummary): 'ok' | 'disputed' | 'silent' | 'progress' {
  if (piece.status === 'returned' || piece.status === 'reclaimed' || piece.status === 'disputed') return 'disputed'
  if (piece.acceptedByTimeout) return 'silent'
  if (piece.status === 'installed') return 'ok'
  return 'progress'
}

export function Demo() {
  const { t } = useTranslation()
  const overview = useOverview()

  return (
    <Section id="demo" eyebrow={t('demo.eyebrow')} title={t('demo.title')} lead={t('demo.lead')}>
      {overview.isPending && <p role="status">{t('demo.loading')}</p>}

      {overview.isError && (
        <div role="alert">
          <p>
            <strong>{t('demo.error.title')}.</strong> {t('demo.error.text')}
          </p>
          <button className={styles.retry} type="button" onClick={() => void overview.refetch()}>
            {t('demo.error.retry')}
          </button>
        </div>
      )}

      {overview.data && overview.data.pieces.length === 0 && <p>{t('demo.empty')}</p>}

      {overview.data && overview.data.pieces.length > 0 && (
        <ul className={styles.grid}>
          {overview.data.pieces.map((piece) => (
            <li key={piece.id} className={styles.card}>
              <StatusBadge status={piece.status} />
              <h3 className={styles.title}>
                <Link className={styles.link} to={piecePath(piece.id)}>
                  {t('piece.title', { id: piece.id })}
                </Link>
              </h3>
              <p className={styles.units}>{t('piece.units', { count: piece.units })}</p>
              <p className={styles.story}>{t(`demo.story.${storyOf(piece)}`)}</p>
              <p className={styles.open} aria-hidden="true">
                {t('demo.open')} →
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}