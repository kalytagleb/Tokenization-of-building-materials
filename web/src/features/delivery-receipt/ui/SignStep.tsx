import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getPublicClient } from '@/shared/chain'
import { shortHash, formatDateTime } from '@/shared/lib'
import type { ReceiptInfo } from '../model/fetchReceiptInfo'
import { RECEIPT_VALIDITY_SECONDS, receiptLink, type ReceiptPayload } from '../model/receipt'
import type { WalletState } from '../model/useWallet'
import { explainError, signReceipt, type WalletProblem } from '../model/wallet'
import styles from './Receipt.module.css'

interface Props {
  info: ReceiptInfo
  wallet: WalletState
  isReceiver: boolean
  path: string 
}

export function SignStep({ info, wallet, isReceiver, path }: Props) {
  const { t, i18n } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<WalletProblem | null>(null)
  const [signed, setSigned] = useState<{ payload: ReceiptPayload; link: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const canSign = isReceiver && wallet.rightNetwork && wallet.provider !== null && wallet.account !== null

  async function sign() {
    if (!wallet.provider || !wallet.account) return
    setBusy(true)
    setProblem(null)
    try {
      const block = await getPublicClient().getBlock()
      const signedAt = Number(block.timestamp)
      const signature = await signReceipt(wallet.provider, wallet.account, { pieceId: info.pieceId, amount: info.amount, signedAt })
      const payload = { signedAt, signature }
      setSigned({ payload, link: receiptLink(window.location.origin, path, payload) })
    } catch (error) {
      setProblem(explainError(error))
    } finally {
      setBusy(false)
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="sign-title">
      <h2 id="sign-title" className={styles.cardTitle}>
        {t('receipt.sign.title')}
      </h2>
      <p className={styles.note}>{t('receipt.sign.text')}</p>
      <p className={styles.fact}>{t('receipt.sign.whatYouSign', { id: info.pieceId.toString(), amount: info.amount.toString() })}</p>
      <p className={styles.note}>{t('receipt.sign.free')}</p>

      {!isReceiver && (
        <p className={styles.note}>
          {t('receipt.sign.onlyReceiver', { building: info.buildingId })} <code>{shortHash(info.receiver)}</code>
        </p>
      )}

      {!signed && (
        <button className={styles.button} type="button" disabled={!canSign || busy} onClick={() => void sign()}>
          {busy ? t('receipt.sign.signing') : t('receipt.sign.button')}
        </button>
      )}
      {problem && (
        <p className={styles.warn} role="alert">
          {t(`receipt.errors.${problem}`)}
        </p>
      )}

      {signed && (
        <div className={styles.result} role="status">
          <p className={styles.good}>{t('receipt.sign.done')}</p>
          <label className={styles.label} htmlFor="receipt-link">
            {t('receipt.sign.linkLabel')}
          </label>
          <input
            id="receipt-link"
            className={styles.input}
            readOnly
            value={signed.link}
            onFocus={(event) => event.currentTarget.select()}
          />
          <button className={styles.button} type="button" onClick={() => void copy(signed.link)}>
            {copied ? t('receipt.sign.copied') : t('receipt.sign.copy')}
          </button>
          <p className={styles.note}>
            {t('receipt.sign.validUntil', { time: formatDateTime(signed.payload.signedAt + RECEIPT_VALIDITY_SECONDS, i18n.language) })}
          </p>
          <p className={styles.note}>{t('receipt.sign.send')}</p>
        </div>
      )}
    </section>
  )
}