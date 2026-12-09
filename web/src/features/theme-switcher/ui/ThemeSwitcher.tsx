import { useTheme } from "../model/useTheme";
import styles from './ThemeSwitcher.module.css'
import { useTranslation } from 'react-i18next'

export function ThemeSwitcher() {
    const {t} = useTranslation()
    const {theme, toggle} = useTheme()
    const toLight = theme === 'dark'

    return (
        <button
          type="button"
          className={styles.button}
          onClick={toggle}
          aria-label={toLight ? t('theme.toLight') : t('theme.toDark')}
          title={toLight ? t('theme.lightTitle') : t('theme.darkTitle')}
        >
            {toLight ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            )}
        </button>
    )
}