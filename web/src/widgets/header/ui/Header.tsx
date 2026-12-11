import { ThemeSwitcher } from "@/features/theme-switcher";
import styles from './Header.module.css'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/features/language-switcher'
import { Link } from "react-router";

export function Header() {
    const {t} = useTranslation()

    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <Link className={styles.brand} to="/">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z" />
                      <path d="m8.5 12 2.5 2.5 4.5-5" />
                    </svg>
                    <span>{t('header.brand')}</span>
                </Link>
                <div className={styles.actions}>
                    <LanguageSwitcher />
                    <ThemeSwitcher />
                </div>
            </div>
        </header>
    )
}