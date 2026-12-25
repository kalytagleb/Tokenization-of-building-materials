import QRCode from "qrcode";

const LEVEL = 'H'
export const QUIET_ZONE = 4
export interface Qr {
    size: number
    path: string
    viewBox: string
}

export function buildQr(text: string): Qr {
    const {modules} = QRCode.create(text, {errorCorrectionLevel: LEVEL})
    const size = modules.size

    let path = ''
    for (let y=0; y<size; y++) {
        let x = 0
        while (x < size) {
            if (!modules.get(y, x)) {
                x++
                continue
            }
            const start = x
            while (x < size && modules.get(y, x)) x++
            path += `M${start + QUIET_ZONE} ${y + QUIET_ZONE}h${x - start}v1h-${x - start}z`
        }
    }
    const full = size + QUIET_ZONE * 2
    return {
        size,
        path,
        viewBox: `0 0 ${full} ${full}`
    }
}

export function qrToSvgFile(qr: Qr): string {
    const full = qr.size + QUIET_ZONE * 2
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${qr.viewBox}" width="${full * 8}" height="${full * 8}" shape-rendering="crispEdges">` +
        `<rect width="${full}" height="${full}" fill="#fff"/>` +
        `<path d="${qr.path}" fill="#000"/>` +
        `</svg>`
    )
}