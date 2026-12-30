'use client';

import { useEffect } from 'react';
import type { Locale } from '@/lib/alsvid-api';

// 首页访客版是装修快照的静态 HTML（dangerouslySetInnerHTML 注入），
// 快照里的折叠三档按钮没有 React 事件，点击无反应。这里在客户端
// 给快照按钮补上与 LegacyHomepageFallback 的 FoldingSteps 相同的
// 切换行为：标题取按钮自身文案（快照可被运营改字），说明文案与
// 示意图几何复用站内既有 i18n / FoldingSteps，不新增内容口径。
const DESCRIPTIONS: Record<Locale, [string, string, string]> = {
  de: [
    'Fahrkonzept: Rahmen und Räder sind aufgeklappt dargestellt. Diese Skizze ist keine Bedienungsanleitung.',
    'Faltkonzept: Dieser Zustand zeigt eine kompaktere Anordnung des Rahmens. Für das tatsächliche Falten gilt das veröffentlichte Modellhandbuch.',
    'Verstaukonzept: Die Skizze zeigt den kompaktesten dieser drei schematischen Zustände. Die endgültigen Faltmaße sind noch nicht bestätigt.',
  ],
  en: [
    'Riding concept: the frame and wheels are shown unfolded. This schematic is not an operating instruction.',
    'Folding concept: select this state to see the frame move into a more compact arrangement. Actual folding follows the released model manual.',
    'Storage concept: the schematic shows the most compact of these three illustrative states. Final folded dimensions are not confirmed.',
  ],
  zh: [
    '骑行概念：示意图展示展开的车架与车轮，不作为实际操作指南。',
    '折叠概念：查看车架收拢后的示意状态。实际折叠步骤以正式车型手册为准。',
    '收纳概念：示意图展示三种状态中更紧凑的排列，最终折叠尺寸尚未确认。',
  ],
};

// 与 home-interactions.tsx FoldingSteps 相同的三档示意图几何。
const GEOMETRY = [
  { circles: [65, 280], path: 'M65 105L125 45L175 105L65 105M125 45L255 45L280 105L175 105L145 26H115M255 45L248 23H270' },
  { circles: [130, 205], path: 'M130 105L156 45L177 100L130 105M156 45L195 65L205 105L177 100L145 26H125M195 65L230 65' },
  { circles: [130, 205], path: 'M130 105L156 70L177 100L130 105M156 70L195 75L205 105L177 100M156 70L140 62M195 75L226 86' },
] as const;

export function SnapshotFoldingSteps({ locale }: { locale: Locale }) {
  useEffect(() => {
    const root = document.querySelector('.home-route-layout');
    if (!root) return;
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[class*="_fold-step"]'));
    const preview = root.querySelector<HTMLElement>('[class*="_foldPreview"]');
    if (buttons.length < 2 || !preview) return;
    const title = preview.querySelector('strong');
    const description = preview.querySelector('p');
    const circles = Array.from(preview.querySelectorAll('svg circle'));
    const path = preview.querySelector('svg path');
    // 第 1 档说明保留快照原文（运营可能已改字），只在切回时恢复。
    const originalDescription = description?.textContent || DESCRIPTIONS[locale][0];
    const select = (index: number) => {
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      const label = buttons[index]?.querySelector('b')?.textContent?.trim();
      if (title && label) title.textContent = label;
      if (description) description.textContent = index === 0 ? originalDescription : DESCRIPTIONS[locale][index] || originalDescription;
      const geometry = GEOMETRY[index] || GEOMETRY[0];
      circles.forEach((circle, i) => { if (geometry.circles[i] != null) circle.setAttribute('cx', String(geometry.circles[i])); });
      path?.setAttribute('d', geometry.path);
    };
    const handlers = buttons.map((button, index) => {
      const handler = () => select(index);
      button.addEventListener('click', handler);
      return handler;
    });
    return () => buttons.forEach((button, index) => button.removeEventListener('click', handlers[index]));
  }, [locale]);
  return null;
}
