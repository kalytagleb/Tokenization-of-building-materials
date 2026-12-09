import styles from './HomePage.module.css'

export function HomePage() {
    return (
        <div className={styles.page}>
            <section className={styles.hero}>
                <p className={styles.eyebrow}>Verifiable supply chain</p>
                <h1 className={styles.title}>The history of every material, from the quarry to the wall</h1>
                <p className={styles.lead}>
                  Who extracted it, who made it, who checked it and where it is built in. All of it can be verified by anyone.
                </p>
                <a className={styles.link} href='#tokens'>
                    See the design tokens -
                </a>
            </section>

            <section id='tokens' className={styles.card}>
                <h2 className={styles.cardTitle}>Design tokens (temporaty block)</h2>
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
        </div>
    )
}