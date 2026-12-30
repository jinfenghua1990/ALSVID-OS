// 全站统一线条图标（第一块设计语言：1.6 描边、圆角端点）。
// 替代服务/经销商等页面的 emoji 与字符占位图标，颜色继承 currentColor。
const PATHS: Record<string, React.ReactNode> = {
  manual: (<><path d="M6 3h13a1 1 0 0 1 1 1v17l-3.5-2.4L13 21l-3.5-2.4L6 21V4a1 1 0 0 1 1-1Z" /><path d="M9 8h7M9 12h7" /></>),
  video: (<><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10.5 9.5 4.5 2.5-4.5 2.5v-5Z" /></>),
  doc: (<><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M14 3v5h5M9.5 13h5M9.5 17h5" /></>),
  shield: (<><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" /><path d="m9 11.5 2.2 2.2L15.5 9.5" /></>),
  box: (<><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>),
  returns: (<><path d="M4 9a8 8 0 0 1 14.3-3L20 8" /><path d="M20 3v5h-5" /><path d="M20 15a8 8 0 0 1-14.3 3L4 16" /><path d="M4 21v-5h5" /></>),
  chat: (<><path d="M21 12a8 8 0 0 1-8 8H4l2.3-2.9A8 8 0 1 1 21 12Z" /><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" /></>),
  pin: (<><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" /><circle cx="12" cy="10" r="2.6" /></>),
  wrench: (<><path d="M14.7 6.3a4.5 4.5 0 0 0-6 5.6L3 17.6V21h3.4l5.7-5.7a4.5 4.5 0 0 0 5.6-6l-3 3-2.4-.6-.6-2.4 3-3Z" /></>),
  bolt: (<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" />),
  gem: (<><path d="M7 3h10l4 6-9 12L3 9l4-6Z" /><path d="M3 9h18M12 21 8.5 9 12 3l3.5 6L12 21" /></>),
  handshake: (<><path d="m8 12 3.5 3.5a2 2 0 0 0 2.8 0L17 13" /><path d="M3 8.5 7.5 4a2 2 0 0 1 2.8 0L12 5.7 13.7 4a2 2 0 0 1 2.8 0L21 8.5a2 2 0 0 1 0 2.8l-2.2 2.2" /><path d="M3 8.5a2 2 0 0 0 0 2.8l2.5 2.5a2 2 0 0 0 2.8 0" /></>),
  lock: (<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15.5v2" /></>),
  check: (<><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5.5" /></>),
  warning: (<><path d="M12 4 2.8 20h18.4L12 4Z" /><path d="M12 10v4.5M12 17.2h.01" /></>),
};

export type LineIconName = keyof typeof PATHS;

export function LineIcon({ name, size = 26 }: { name: LineIconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      {PATHS[name]}
    </svg>
  );
}

// 评价星级：实心/空心 SVG 星，替代 ★☆ 字符。
export function StarRating({ rating, size = 15 }: { rating: number; size?: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span role="img" aria-label={`${filled} / 5`} style={{ display: 'inline-flex', gap: 2, verticalAlign: 'middle' }}>
      {[0, 1, 2, 3, 4].map(i => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block' }}
          fill={i < filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
          <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5Z" />
        </svg>
      ))}
    </span>
  );
}
