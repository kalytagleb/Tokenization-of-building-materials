import { useTranslation } from "react-i18next";
import { i18n, type Language } from "@/shared/i18n";

export function useLanguage() {
    useTranslation()
    const language = (i18n.language === 'ru' ? 'ru' : 'en') satisfies Language

    const change = (next: Language) => {
        void i18n.changeLanguage(next)
    }

    return {language, change}
}