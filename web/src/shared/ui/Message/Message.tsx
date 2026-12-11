import type { ReactNode } from "react"
import styles from './Message.module.css'

interface MessageProps {
    title: string
    text: string
    children?: ReactNode
}

export function Message({title, text, children}: MessageProps) {
    return (
        <div className={styles.message}>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.text}>{text}</p>
            {children}
        </div>
    )
}