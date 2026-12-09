import styles from './HomePage.module.css'
import { useTranslation } from 'react-i18next'

export function HomePage() {
    const { t } = useTranslation()

    return (
        <div className={styles.page}>
            <section className={styles.hero}>
                <p className={styles.eyebrow}>{t('home.eyebrow')}</p>
                <h1 className={styles.title}>{t('home.title')}</h1>
                <p className={styles.lead}>{t('home.lead')}</p>
                <a className={styles.link} href='#tokens'>
                    {t('home.tokensLink')}
                </a>
            </section>

            <section id='tokens' className={styles.card}>
                <h2 className={styles.cardTitle}>{t('home.tokensTitle')}</h2>
                <div className={styles.swatches}>
                    {['--color-bg', '--color-surface', '--color-surface-2', '--color-border', '--color-text', '--color-accent'].map(
                      (name) => (
                        <div key={name} className={styles.swatch}>
                          <span className={styles.chip} style={{ background: `var(${name})` }} />
                          <code>{name}</code>
                        </div>
                      ),
                    )}
                </div>
            </section>

            <section className={`${styles.card} ${styles.second}`}>
                <h2 className={styles.cardTitle}>{t('home.pluralsTitle')}</h2>
                <ul className={styles.plurals}>
                    {[1, 2, 5, 21].map((count) => (
                        <li key={count}>{t('home.pieces', { count })}</li>
                    ))}
                </ul>
            </section>
        </div>
    )
}