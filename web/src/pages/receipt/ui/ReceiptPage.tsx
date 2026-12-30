import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import { getPublicClient } from '@/shared/chain'
import { CONTRACTS, RECEIPTS_AVAILABLE } from '@/shared/config'
import { Message } from '@/shared/ui'
import { shortHash } from '@/shared/lib'
import { SignStep, SubmitStep, WalletBar, fetchReceiptInfo, receiptFromHash, useWallet } from '@/features/delivery-receipt'
import { StatusBadge, isKnownDeployment, parsePieceId, piecePath, receiptPath } from '@/entities/piece'
import type { PieceStatus } from '@/entities/piece'
import { STATUS_BY_STATE } from '@/entities/piece/model/status'
import styles from './ReceiptPage.module.css'

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export function ReceiptPage() {
  const { t } = useTranslation()
  const { network, token, id } = useParams()
  const { hash } = useLocation()
  const known = isKnownDeployment(network, token)
  const pieceId = parsePieceId(id)
  const wallet = useWallet()

  const query = useQuery({
    queryKey: ['receipt-info', CONTRACTS.token, CONTRACTS.receipts, pieceId],
    queryFn: () => fetchReceiptInfo(getPublicClient(), pieceId as number),
    enabled: known && pieceId !== null && RECEIPTS_AVAILABLE,
    staleTime: 10_000,
    retry: 2,
  })

  if (!known || pieceId === null || query.data === null) {
    return (
      <Message title={t('notFound.title')} text={known ? t('notFound.piece') : t('notFound.deployment')}>
        <Link to="/">{t('notFound.home')}</Link>
      </Message>
    )
  }
  if (!RECEIPTS_AVAILABLE) {
    return (
      <Message title={t('receipt.unavailable.title')} text={t('receipt.unavailable.text')}>
        <Link to={piecePath(pieceId)}>{t('receipt.back')}</Link>
      </Message>
    )
  }
  if (query.isPending) {
    return (
      <p className={styles.status} role="status">
        {t('receipt.loading')}
      </p>
    )
  }
  if (query.isError) {
    return (
      <Message title={t('receipt.error.title')} text={t('receipt.error.text')}>
        <button className={styles.retry} type="button" onClick={() => void query.refetch()}>
          {t('receipt.error.retry')}
        </button>
      </Message>
    )
  }

  const info = query.data
  const status = STATUS_BY_STATE[info.state] as PieceStatus
  const role = wallet.account
    ? sameAddress(wallet.account, info.receiver)
      ? 'receiver'
      : sameAddress(wallet.account, info.transporter)
        ? 'transporter'
        : 'other'
    : null
  const onTheRoad = info.state === 1 

  return (
    <article className={styles.page}>
      <Link className={styles.back} to={piecePath(pieceId)}>
        <span aria-hidden="true">← </span>
        {t('receipt.back')}
      </Link>

      <header className={styles.head}>
        <p className={styles.eyebrow}>{t('receipt.eyebrow')}</p>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{t('receipt.title', { id: pieceId })}</h1>
          <StatusBadge status={status} />
        </div>
        <p className={styles.lead}>{t('receipt.intro')}</p>
        <dl className={styles.facts}>
          <div>
            <dt>{t('receipt.facts.quantity')}</dt>
            <dd>{t('piece.units', { count: Number(info.amount) })}</dd>
          </div>
          <div>
            <dt>{t('receipt.facts.receiver')}</dt>
            <dd>
              <code>{shortHash(info.receiver)}</code>
            </dd>
          </div>
          <div>
            <dt>{t('receipt.facts.transporter')}</dt>
            <dd>
              <code>{shortHash(info.transporter)}</code>
            </dd>
          </div>
        </dl>
      </header>

      {!onTheRoad ? (
        <section className={styles.notice} role="status">
          <h2 className={styles.noticeTitle}>{t('receipt.notOnTheRoad.title')}</h2>
          <p>{t('receipt.notOnTheRoad.text')}</p>
          <Link to={piecePath(pieceId)}>{t('receipt.back')}</Link>
        </section>
      ) : (
        <>
          <WalletBar wallet={wallet} role={role} />
          <SignStep info={info} wallet={wallet} isReceiver={role === 'receiver'} path={receiptPath(pieceId)} />
          <SubmitStep info={info} wallet={wallet} isTransporter={role === 'transporter'} fromLink={receiptFromHash(hash)} />
        </>
      )}
    </article>
  )
}