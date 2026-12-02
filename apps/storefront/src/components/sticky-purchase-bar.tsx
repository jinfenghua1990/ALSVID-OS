'use client';

import { useEffect, useState, type RefObject } from 'react';

export function StickyPurchaseBar({ target, price, label, busy, disabled, message, onBuy }: {
  target: RefObject<HTMLButtonElement | null>;
  price: string;
  label: string;
  busy: boolean;
  disabled: boolean;
  message: string;
  onBuy: () => void;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const button = target.current;
      const nav = button?.closest('.product-page')?.querySelector('.product-section-nav--single');
      const top = nav?.getBoundingClientRect().bottom ?? 0;
      setVisible(Boolean(button && button.getBoundingClientRect().bottom <= top));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, [target]);

  return <aside className="sticky-purchase-bar" aria-label={label} hidden={!visible} aria-busy={busy}>
    <strong>{price}</strong>
    <button className="button" type="button" disabled={disabled} onClick={onBuy}>{label}</button>
    {message && <small aria-hidden="true">{message}</small>}
  </aside>;
}
