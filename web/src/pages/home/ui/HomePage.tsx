import styles from './HomePage.module.css'
import { Compare } from './Compare'
import { Hero } from './Hero'
import { HowItWorks } from './HowItWorks'
import { StatsStrip } from './StatsStrip'
import { Demo } from './Demo'

export function HomePage() {
    return (
        <div className={styles.page}>
            <Hero />
            <StatsStrip />
            <HowItWorks />
            <Demo />
            <Compare />
        </div>
    )
}