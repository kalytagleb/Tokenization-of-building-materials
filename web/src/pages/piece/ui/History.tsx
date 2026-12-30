import { useTranslation } from 'react-i18next'
import { Section } from '@/shared/ui'
import { formatDateTime, shortHash } from '@/shared/lib'
import { txUrl } from '@/shared/config'
import type { EventKind, PiecePassport } from '@/entities/piece'
import styles from './History.module.css'

const WARNING_EVENTS: readonly EventKind[] = ['certifierRejected', 'deliveryDisputed', 'disputeReturned', 'disputeExpired', 'batchRevoked']

export function History({ piece }: { piece: PiecePassport }) {
  const { t, i18n } = useTranslation()

  return (
    <Section id="history" eyebrow={t('piece.history.eyebrow')} title={t('piece.history.title')} lead={t('piece.history.lead')}>
      {!piece.historyComplete && (
        <p className={styles.warning} role="status">
          {t('piece.history.incomplete')}
        </p>
      )}
      <ol className={styles.list}>
        {piece.events.map((event) => (
          <li key={event.tx} className={styles.item}>
            <span className={`${styles.dot} ${WARNING_EVENTS.includes(event.kind) ? styles.warn : ''}`} aria-hidden="true" />
            <h3 className={styles.title}>{t(`piece.events.${event.kind}.title`)}</h3>
            <p className={styles.text}>{t(`piece.events.${event.kind}.text`, { score: event.score })}</p>
            <p className={styles.meta}>
              {event.timestamp !== undefined && (
                <>
                  <time dateTime={new Date(event.timestamp * 1000).toISOString()}>{formatDateTime(event.timestamp, i18n.language)}</time> *{' '}
                </>
              )}
              {event.role && (
                <>
                  {t('piece.history.by')} {t(`roles.${event.role}`)} *{' '}
                </>
              )}
              <a href={txUrl(event.tx)} target="_blank" rel="noopener noreferrer">
                <code>{shortHash(event.tx)}</code> ↗
                <span className="visually-hidden">
                  {' '}
                  ({t('piece.history.viewTx')}, {t('newTab')})
                </span>
              </a>
            </p>
          </li>
        ))}
      </ol>
    </Section>
  )
}