'use client';

import { useEffect, useRef, useState } from 'react';

// 首页宣传视频在首屏之下：preload="none" + 进入视口才播放，避免访客一打开
// 首页就整段下载 4MB+ 视频与首屏图抢带宽。离开视口暂停；系统开启
// 「减少动态效果」时不自动播放，改为显示控件由访客手动播放。
export function ShowcaseVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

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
            video.play().catch(() => { /* 自动播放被拒时保留 poster，不报错 */ });
          } else {
            video.pause();
          }
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={ref}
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
  );
}
