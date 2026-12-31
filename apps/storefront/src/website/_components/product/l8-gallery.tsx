"use client";

import { useState } from "react";
import { translator, type Locale } from "../../_lib/i18n";
import styles from "./l8-product.module.css";
import { optimizedImageProps } from "@/lib/image-src";

export function L8Gallery({ locale, catalogImages, productTitle }: { locale: Locale; catalogImages?: { url: string }[]; productTitle?: string }) {
  const [photo, setPhoto] = useState<"side" | "folded">("side");
  const t = translator(locale);
  const photos = ["side", "folded"] as const;
  return <div className={styles.gallery} data-l8-gallery>
    <div className={styles.stage} id="l8-photo" aria-live="polite">
      <span className={styles.backdrop} aria-hidden="true">L8</span>
      <img key={photo} {...optimizedImageProps(photo === "side" ? catalogImages?.[0]?.url || `/products/l8/retouched-${photo}.webp` : catalogImages?.[1]?.url || `/products/l8/retouched-${photo}.webp`, [640, 828, 1200], "(max-width:900px) 92vw, 1024px")} width={1024} height={1024}
        alt={productTitle || t(`l8.gallery.${photo}.alt`)} fetchPriority="high" data-l8-photo={photo} />
    </div>
    <div className={styles.galleryControls} role="group" aria-label={t("l8.gallery.label")}>
      {photos.map(id => <button key={id} type="button" aria-controls="l8-photo" aria-pressed={photo === id}
        onClick={() => setPhoto(id)}>{t(`l8.gallery.${id}`)}</button>)}
    </div>
    <p className={styles.note}>{t("l8.photo.note")}</p>
    <a className={styles.note} data-l8-original href={`/products/l8/reference-${photo}.png`} target="_blank" rel="noreferrer">{t("l8.original")}</a>
  </div>;
}
