import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { getPublicClient } from '@/shared/chain'
import { txUrl } from '@/shared/config'
import { shortHash } from '@/shared/lib'
import { piecePath } from '@/entities/piece'
import type { ReceiptInfo } from '../model/fetchReceiptInfo'
import { checkReceipt, parseReceiptText, type ReceiptCheck, type ReceiptPayload } from '../model/receipt'
import type { WalletState } from '../model/useWallet'
import { explainError, submitReceipt, waitForTransaction, type WalletProblem } from '../model/wallet'
import styles from './Receipt.module.css'

interface Props {
  info: ReceiptInfo
  wallet: WalletState
  isTransporter: boolean
  fromLink: ReceiptPayload | null 
}

type Phase = 'idle' | 'sending' | 'pending' | 'done' | 'failed'

export function SubmitStep({ info, wallet, isTransporter, fromLink }: Props) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [pasted, setPasted] = useState('')
  const [pastedInvalid, setPastedInvalid] = useState(false)
  const [fromPaste, setFromPaste] = useState<ReceiptPayload | null>(null)
  const [check, setCheck] = useState<ReceiptCheck | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [problem, setProblem] = useState<WalletProblem | null>(null)
  const [tx, setTx] = useState<string | null>(null)

  const payload = fromPaste ?? fromLink

  useEffect(() => {
    let current = true
    setCheck(null)
    if (payload) {
      void (async () => {
        let now = Math.floor(Date.now() / 1000)
        try {
          now = Number((await getPublicClient().getBlock()).timestamp)
        } catch {
            // the node did not answer
        }
        const result = await checkReceipt(payload, { pieceId: info.pieceId, amount: info.amount, receiver: info.receiver }, now)
        if (current) setCheck(result)
      })()
    }
    return () => {
      current = false
    }
  }, [payload, info])

  function onPaste(text: string) {
    setPasted(text)
    if (!text.trim()) {
      setFromPaste(null)
      setPastedInvalid(false)
      return
    }
    const parsed = parseReceiptText(text)
    setFromPaste(parsed)
    setPastedInvalid(parsed === null)
  }

  const canSubmit =
    isTransporter && wallet.rightNetwork && wallet.provider !== null && wallet.account !== null && payload !== null && check === 'valid' && phase === 'idle'

  async function submit() {
    if (!wallet.provider || !wallet.account || !payload) return
    setProblem(null)
    setPhase('sending')
    try {
      const hash = await submitReceipt(wallet.provider, wallet.account, info.pieceId, payload)
      setTx(hash)
      setPhase('pending')
      const ok = await waitForTransaction(hash)
      setPhase(ok ? 'done' : 'failed')
      await queryClient.invalidateQueries({ queryKey: ['piece'] })
    } catch (error) {
      setProblem(explainError(error))
      setPhase('idle')
    }
  }

  return (
    <section className={styles.card} aria-labelledby="submit-title">
      <h2 id="submit-title" className={styles.cardTitle}>
        {t('receipt.submit.title')}
      </h2>
      <p className={styles.note}>{t('receipt.submit.text')}</p>

      {!isTransporter && (
        <p className={styles.note}>
          {t('receipt.submit.onlyTransporter')} <code>{shortHash(info.transporter)}</code>
        </p>
      )}

      {!fromLink && (
        <>
          <label className={styles.label} htmlFor="receipt-paste">
            {t('receipt.submit.pasteLabel')}
          </label>
          <input
            id="receipt-paste"
            className={styles.input}
            value={pasted}
            placeholder={t('receipt.submit.pastePlaceholder')}
            onChange={(event) => onPaste(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          {pastedInvalid && (
            <p className={styles.warn} role="alert">
              {t('receipt.submit.pasteInvalid')}
            </p>
          )}
        </>
      )}

      {payload && check && (
        <p className={check === 'valid' ? styles.good : styles.warn} role="status">
          {t(`receipt.submit.check.${check}`)}
        </p>
      )}

      {phase !== 'done' && phase !== 'failed' && (
        <button className={styles.button} type="button" disabled={!canSubmit} onClick={() => void submit()}>
          {phase === 'sending' ? t('receipt.submit.sending') : phase === 'pending' ? t('receipt.submit.pending') : t('receipt.submit.button')}
        </button>
      )}
      {problem && (
        <p className={styles.warn} role="alert">
          {t(`receipt.errors.${problem}`)}
        </p>
      )}

      {tx && (
        <p className={styles.note}>
          <a href={txUrl(tx)} target="_blank" rel="noopener noreferrer">
            {t('receipt.submit.viewTx')} <code>{shortHash(tx)}</code> ↗<span className="visually-hidden"> ({t('newTab')})</span>
          </a>
        </p>
      )}
      {phase === 'done' && (
        <p className={styles.good} role="status">
          {t('receipt.submit.done')} <Link to={piecePath(Number(info.pieceId))}>{t('receipt.submit.viewPassport')}</Link>
        </p>
      )}
      {phase === 'failed' && (
        <p className={styles.warn} role="alert">
          {t('receipt.submit.failed')}
        </p>
      )}
    </section>
  )
}