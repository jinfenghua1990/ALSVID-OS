// Versioned authoring assets; originals and previous cutouts remain available for comparison.
// 展示走图片优化器响应式档位（原图 PNG 单张 87–255KB 直出太重）；
// src 仍保留为优化器最大档，.src 单独引用（海报/预载）同样受益。
import { optimizedImageProps } from "@/lib/image-src";

const photo = (src: string, width: number, height: number) => ({
  ...optimizedImageProps(src, [640, 828, 1200], "(max-width:900px) 92vw, 940px"),
  width,
  height,
});

export const fc1Photos = {
  side: photo("/images/a1-ultra/a1-ultra-side-transparent-4k.png", 940, 724),
  "rear-three-quarter": photo("/images/a1-ultra/a1-ultra-studio-kv-4k.jpg", 757, 790),
  folded: photo("/products/fc1/folded-transparent-v3.png", 886, 806),
  "hidden-carbon-front-suspension": photo("/products/fc1/hidden-carbon-front-suspension-transparent-v3.png", 1333, 2000),
  "dnm-rear-air-shock": photo("/products/fc1/dnm-rear-air-shock-transparent-v3.png", 2000, 1333),
  "shimano-chain-drivetrain": photo("/products/fc1/shimano-chain-drivetrain-transparent-v3.png", 1536, 1024),
  "handlebar-display": photo("/products/fc1/handlebar-display-transparent-v3.png", 1536, 1024),
} as const;
