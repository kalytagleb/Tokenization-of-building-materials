import { useCallback, useState } from "react";

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'theme'

function readTheme(): Theme {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

export function useTheme() {
    const [theme, setTheme] = useState<Theme>(readTheme)

    const toggle = useCallback(() => {
        const next: Theme = theme === 'dark' ? 'light' : 'dark'
        document.documentElement.dataset.theme = next
        try {
            localStorage.setItem(STORAGE_KEY, next)
        } catch {

        }
        setTheme(next)
    }, [theme])

    return {
        theme,
        toggle
    }
}