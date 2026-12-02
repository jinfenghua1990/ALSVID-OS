'use client';

import { Children, useRef, useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/alsvid-api';

const labels = {
  de: ['Bildergalerie', 'Vorheriges Bild', 'Nächstes Bild'],
  en: ['Image gallery', 'Previous image', 'Next image'],
  zh: ['图片轮播', '上一张', '下一张'],
};

export function HomeCarouselTrack({ children, locale }: { children: ReactNode; locale: Locale }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = Children.count(children);
  const [gallery, previous, next] = labels[locale];
  const move = (step: number) => {
    const node = track.current;
    if (!node) return;
    const index = Math.max(0, Math.min(count - 1, active + step));
    const behavior = window.matchMedia('(prefers-reduced-motion: no-preference) and (update: fast)').matches ? 'smooth' : 'instant';
    node.scrollTo({ left: index * node.clientWidth, behavior });
  };

  return <>
    <div className="cms-carousel__track" ref={track} role="group" aria-label={gallery}
      onScroll={event => {
        const { scrollLeft, clientWidth } = event.currentTarget;
        if (clientWidth) setActive(Math.max(0, Math.min(count - 1, Math.round(scrollLeft / clientWidth))));
      }}>
      {children}
    </div>
    {count > 1 && <div className="cms-carousel__controls">
      <button type="button" onClick={() => move(-1)} disabled={active === 0}>{previous}</button>
      <span aria-live="polite">{active + 1} / {count}</span>
      <button type="button" onClick={() => move(1)} disabled={active === count - 1}>{next}</button>
    </div>}
  </>;
}
