import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { CONTRACTS, addressUrl, RECEIPTS_AVAILABLE } from '@/shared/config'
import { Message } from '@/shared/ui'
import { shortHash } from '@/shared/lib'
import { StatusBadge, isKnownDeployment, parsePieceId, receiptPath, usePiece } from '@/entities/piece'
import { History } from './History'
import { Impact } from './Impact'
import { LockNotice } from './LockNotice'
import styles from './PiecePage.module.css'
import { PieceQr } from '@/features/piece-qr'

export function PiecePage() {
    const {t} = useTranslation()
    const {network, token, id} = useParams()
    const known = isKnownDeployment(network, token)
    const pieceId = parsePieceId(id)

    const query = usePiece(known ? pieceId : null)

    if (!known) {
        return (
            <Message title={t('notFound.title')} text={t('notFound.deployment')}>
                <Link to="/">{t('notFound.home')}</Link>
            </Message>
        )
    }

    if (pieceId === null || query.data === null) {
        return (
            <Message title={t('notFound.title')} text={t('notFound.piece')}>
                <Link to="/">{t('notFound.home')}</Link>
            </Message>
        )
    }

    if (query.isPending) {
        return (
            <p className={styles.status} role='status'>
                {t('piece.loading')}
            </p>
        )
    }

    if (query.isError) {
        return (
            <Message title={t('piece.error.title')} text={t('piece.error.text')}>
                <button className={styles.retry} type='button' onClick={() => void query.refetch()}>
                    {t('piece.error.retry')}
                </button>
            </Message>
        )
    }

    const piece = query.data

    return (
        <article className={styles.page}>
            <Link className={styles.back} to="/">
                <span aria-hidden="true">-</span>
                {t('piece.back')}
            </Link>

            <header className={styles.head}>
                <p className={styles.eyebrow}>{t('piece.eyebrow')}</p>
                <div className={styles.titleRow}>
                    <h1 className={styles.title}>{t('piece.title', {id: piece.id})}</h1>
                    <StatusBadge status={piece.status}/>
                </div>

                <dl className={styles.facts}>
                    <div>
                        <dt>{t('piece.facts.quantity')}</dt>
                        <dd>{t('piece.units', {count: piece.units})}</dd>
                    </div>
                    <div>
                        <dt>{t('piece.facts.batch')}</dt>
                        <dd>#{piece.batchId}</dd>
                    </div>
                    <div>
                        <dt>{t('piece.facts.building')}</dt>
                        <dd>#{piece.buildingId}</dd>
                    </div>
                    <div>
                        <dt>{t('piece.facts.token')}</dt>
                        <dd>
                            <a href={addressUrl(CONTRACTS.token)} target='_blank' rel='noopener noreferrer'>
                                <code>{shortHash(CONTRACTS.token)}</code> ^<span className='visually-hidden'> ({t('newTab')})</span>
                            </a>
                        </dd>
                    </div>
                </dl>
            </header>

            {RECEIPTS_AVAILABLE && piece.status === 'dispatched' && (
                <section className={styles.receiptCard} aria-labelledby="receipt-card-title">
                    <h2 id="receipt-card-title" className={styles.receiptTitle}>
                        {t('piece.receiptCard.title')}
                    </h2>
                    <p>{t('piece.receiptCard.text')}</p>
                    <Link className={styles.retry} to={receiptPath(piece.id)}>
                        {t('piece.receiptCard.button')}
                    </Link>
                </section>
            )}

            <LockNotice piece={piece} />
            <Impact piece={piece} />
            <History piece={piece} />
            <PieceQr piece={piece} />
        </article>
    )
}