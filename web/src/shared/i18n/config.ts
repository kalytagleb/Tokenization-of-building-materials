import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './locales/en'
import { ru } from './locales/ru'

export const LANGUAGES = ['en', 'ru'] as const
export type Language = (typeof LANGUAGES)[number]

const STORAGE_KEY = 'lang'

function isLanguage(value: string | null): value is Language {
    return LANGUAGES.some((language) => language === value)
}

function detectLanguage(): Language {
    try {
        const saved = localStorage.getItem(STORAGE_KEY)
        if (isLanguage(saved)) return saved
    } catch {

    }
    return navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en'
}

void i18n.use(initReactI18next).init({
    resources: {en: {translation: en}, ru: {translation: ru}},
    lng: detectLanguage(),
    fallbackLng: 'en',
    interpolation: {escapeValue: false},
    initAsync: false,
})

function applyLanguage(language: string) {
    document.documentElement.lang = language
    document.title = i18n.t('meta.title')
    try {
        localStorage.setItem(STORAGE_KEY, language)
    } catch {

    }
}
i18n.on('languageChanged', applyLanguage)
applyLanguage(i18n.language)

export {i18n}