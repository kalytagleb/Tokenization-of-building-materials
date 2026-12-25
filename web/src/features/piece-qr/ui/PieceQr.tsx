import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { piecePath, type PiecePassport } from "@/entities/piece";
import { buildQr, qrToSvgFile } from "../model/qr";
import styles from "./PieceQr.module.css";

export function PieceQr({ piece }: { piece: PiecePassport }) {
  const { t } = useTranslation();

  const url = `${window.location.origin}${piecePath(piece.id)}`;
  const qr = useMemo(() => buildQr(url), [url]);

  function download() {
    const blob = new Blob([qrToSvgFile(qr)], { type: "image/svg+xml" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `piece-${piece.id}-qr.svg`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <section className={styles.block} aria-labelledby="qr-title">
      <h2 id="qr-title" className={styles.heading}>
        {t("piece.qr.title")}
      </h2>
      <p className={styles.lead}>{t("piece.qr.lead")}</p>

      <div className={styles.label} data-print-area>
        <svg
          className={styles.code}
          viewBox={qr.viewBox}
          role="img"
          aria-label={t("piece.qr.alt", { id: piece.id })}
          shapeRendering="crispEdges"
        >
          <rect width="100%" height="100%" fill="#fff" />
          <path d={qr.path} fill="#000" />
        </svg>
        <div className={styles.caption}>
          <p className={styles.captionTitle}>
            {t("piece.title", { id: piece.id })}
          </p>
          <p>{t("piece.units", { count: piece.units })}</p>
          <p className={styles.url}>{url}</p>
        </div>
      </div>

      <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={download}>
          {t("piece.qr.download")}
        </button>
        <button
          className={styles.button}
          type="button"
          onClick={() => window.print()}
        >
          {t("piece.qr.print")}
        </button>
      </div>

      <p className={styles.note}>{t("piece.qr.note")}</p>
    </section>
  );
}
