import { useTranslation } from 'react-i18next'
import { CHAIN } from '@/shared/config'
import { shortHash } from '@/shared/lib'
import type { WalletState } from '../model/useWallet'
import styles from './Receipt.module.css'

export function WalletBar({ wallet, role }: { wallet: WalletState; role: 'receiver' | 'transporter' | 'other' | null }) {
  const { t } = useTranslation()

  if (!wallet.provider) {
    return (
      <section className={styles.card} aria-labelledby="wallet-title">
        <h2 id="wallet-title" className={styles.cardTitle}>
          {t('receipt.wallet.title')}
        </h2>
        <p className={styles.note}>{t('receipt.wallet.none')}</p>
      </section>
    )
  }

  return (
    <section className={styles.card} aria-labelledby="wallet-title">
      <h2 id="wallet-title" className={styles.cardTitle}>
        {t('receipt.wallet.title')}
      </h2>
      {wallet.account ? (
        <>
          <p className={styles.row}>
            <span>{t('receipt.wallet.connected')}</span> <code>{shortHash(wallet.account)}</code>
            {role && <span className={styles.chip}>{t(`receipt.wallet.role.${role}`)}</span>}
          </p>
          {!wallet.rightNetwork && (
            <p className={styles.warn} role="alert">
              {t('receipt.wallet.wrongNetwork', { network: CHAIN.name })}{' '}
              <button className={styles.linkButton} type="button" onClick={() => void wallet.connect()}>
                {t('receipt.wallet.switch')}
              </button>
            </p>
          )}
        </>
      ) : (
        <button className={styles.button} type="button" disabled={wallet.busy} onClick={() => void wallet.connect()}>
          {wallet.busy ? t('receipt.wallet.connecting') : t('receipt.wallet.connect')}
        </button>
      )}
      {wallet.problem && (
        <p className={styles.warn} role="alert">
          {t(`receipt.errors.${wallet.problem}`)}
        </p>
      )}
    </section>
  )
}