import { ThemeSwitcher } from "@/features/theme-switcher";
import styles from './Header.module.css'

export function Header() {
    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <a className={styles.brand} href="/">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z" />
                      <path d="m8.5 12 2.5 2.5 4.5-5" />
                    </svg>
                    <span>Material Passport</span>
                </a>
                <div className={styles.actions}>
                    <ThemeSwitcher />
                </div>
            </div>
        </header>
    )
}