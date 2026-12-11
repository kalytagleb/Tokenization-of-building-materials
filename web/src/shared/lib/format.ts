export function formatNumber(value: number, locale: string, maxFractionDigits = 2): string {
    return new Intl.NumberFormat(locale, {maximumFractionDigits: maxFractionDigits}).format(value)
}

export function shortHash(hash: string): string {
    return `${hash.slice(0, 6)}...${hash.slice(-4)}`
}