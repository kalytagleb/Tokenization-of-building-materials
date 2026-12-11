import type { ReactNode } from 'react'
import styles from './Section.module.css'

interface SectionProps {
    id?: string
    eyebrow: string
    title: string
    lead?: string
    children: ReactNode
}

export function Section({id, eyebrow, title, lead, children}: SectionProps) {
    return (
        <section id={id} className={styles.section} aria-labelledby={id ? `${id}-title` : undefined}>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h2 id={id ? `${id}-title` : undefined} className={styles.title}>
                {title}
            </h2>
            {lead && <p className={styles.lead}>{lead}</p>}
            <div className={styles.body}>{children}</div>
        </section>
    )
}