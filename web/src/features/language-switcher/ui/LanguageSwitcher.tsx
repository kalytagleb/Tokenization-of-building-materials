import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '@/shared/i18n'
import { useLanguage } from '../model/useLanguage'
import styles from './LanguageSwitcher.module.css'

export function LanguageSwitcher() {
    const {t} = useTranslation()
    const {language, change} = useLanguage()

    return (
        <div className={styles.group} role='group' aria-label={t('language.label')}>
            {LANGUAGES.map((code) => (
                <button
                  key={code}
                  type='button'
                  lang={code}
                  className={styles.button}
                  aria-pressed={language === code}
                  aria-label={t(`language.${code}`)}
                  title={t(`language.${code}`)}
                  onClick={() => change(code)}
                >
                    {code.toUpperCase()}
                </button>
            ))}
        </div>
    )
}