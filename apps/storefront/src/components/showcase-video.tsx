'use client';

import { useEffect, useRef, useState } from 'react';

// 首页宣传视频在首屏之下：preload="none" + 进入视口才播放，避免访客一打开
// 首页就整段下载 4MB+ 视频与首屏图抢带宽。离开视口暂停；系统开启
// 「减少动态效果」时不自动播放，改为显示控件由访客手动播放。
export function ShowcaseVideo({ src, poster, label, pauseLabel = 'Pause', playLabel = 'Play' }: { src: string; poster: string; label: string; pauseLabel?: string; playLabel?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [playing, setPlaying] = useState(false);
  // 访客手动暂停后，视口自动播放不得擅自恢复；离开视口后才重置。
  const manualPause = useRef(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setReducedMotion(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!manualPause.current) video.play().catch(() => { /* 自动播放被拒时保留 poster，不报错 */ });
          } else {
            video.pause();
            manualPause.current = false;
          }
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) { manualPause.current = false; video.play().catch(() => {}); }
    else { manualPause.current = true; video.pause(); }
  };

  return (
    <div className="showcase-video__frame">
    <video
      ref={ref}
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      className="showcase-video__player"
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      controls={reducedMotion}
      aria-label={label}
    />
    {!reducedMotion && <button type="button" className="showcase-video__toggle" onClick={toggle} aria-label={playing ? pauseLabel : playLabel} aria-pressed={playing}>
      {playing
        ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
        : <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>}
    </button>}
    </div>
  );
}
