import Link from 'next/link';
import Image from 'next/image';
import type { Locale } from '@/lib/alsvid-api';
import { ShowcaseVideo } from '@/components/showcase-video';

// 首页装修区块（H01 首屏 + H02 四款车型）：代码侧固定版式，
// 不依赖 CMS 快照内容，保证首屏永远有标题、卖点、CTA 与四款车型入口。
// 文案只写已确认口径：中国直发、申请报价；不写价格、参数、包邮或售后网络承诺。

const copy = {
  de: {
    eyebrow: 'ALSVID Carbon-E-Falträder',
    title: 'Falten. Fahren. Freiheit.',
    intro: 'Leichte Carbon-Klappräder mit Elektroantrieb – kompakt gefaltet für Bahn, Büro und Kofferraum, souverän im Stadtverkehr. Versand direkt aus China, unverbindliche Bestellanfrage mit Angebot.',
    ctaModels: 'Modelle entdecken',
    ctaCompare: 'Alle E-Bikes ansehen',
    modelsTitle: 'Vier Modelle, ein Anspruch',
    modelsIntro: 'Vom kompakten Stadtflitzer bis zum Flaggschiff – finden Sie das Faltrad, das zu Ihrem Alltag passt.',
    detail: 'Mehr erfahren',
    videoTitle: 'ALSVID in Bewegung',
    videoIntro: 'Falten, einsteigen, losfahren – der Alltag mit einem ALSVID Carbon-E-Faltrad.',
    taglines: {
      a1: 'Der kompakte Einstieg ins Carbon-Faltrad',
      l1: 'Leicht und wendig für die Stadt',
      a1Ultra: 'Das Flaggschiff mit Tiefeinstieg',
      l1Pro: 'Mittelmotor-Power für längere Strecken',
    },
  },
  en: {
    eyebrow: 'ALSVID Carbon Folding E-Bikes',
    title: 'Fold. Ride. Freedom.',
    intro: 'Lightweight carbon folding e-bikes – compact for trains, office and car boot, confident in city traffic. Ships directly from China, non-binding order request with quote.',
    ctaModels: 'Explore the models',
    ctaCompare: 'View all e-bikes',
    modelsTitle: 'Four models, one standard',
    modelsIntro: 'From the compact city runabout to the flagship – find the folding bike that fits your day.',
    detail: 'Explore details',
    videoTitle: 'ALSVID in motion',
    videoIntro: 'Fold it, carry it, ride it – everyday life with an ALSVID carbon folding e-bike.',
    taglines: {
      a1: 'The compact entry into carbon folding',
      l1: 'Light and nimble for the city',
      a1Ultra: 'The flagship with low-step frame',
      l1Pro: 'Mid-motor power for longer rides',
    },
  },
  zh: {
    eyebrow: 'ALSVID 碳纤维折叠电助力车',
    title: '折叠 · 骑行 · 自由',
    intro: '轻量碳纤维折叠电助力车，折叠紧凑，地铁、办公室、后备箱都放得下，城市骑行从容。中国直发，非约束性订购申请，确认报价后再决定。',
    ctaModels: '查看四款车型',
    ctaCompare: '浏览全部整车',
    modelsTitle: '四款车型，一个标准',
    modelsIntro: '从紧凑城市款到旗舰款，找到适合你日常的那一辆。',
    detail: '查看详情',
    videoTitle: 'ALSVID 骑行瞬间',
    videoIntro: '折叠、拎起、出发——ALSVID 碳纤维折叠电助力车的日常。',
    taglines: {
      a1: '碳纤维折叠的紧凑入门款',
      l1: '轻巧灵活的城市款',
      a1Ultra: '低跨点旗舰款',
      l1Pro: '中置电机，长距离更从容',
    },
  },
} satisfies Record<Locale, Record<string, unknown>>;

// 四款卡片图必须与车型对版：A1=X7、L1=X8 蓝、A1 Ultra=灰紫 KV、L1 Pro=X5 黑。
// A1/L1 先引用详情页同款目录图（工厂原图，车型正确）；加工好的统一画布 WebP
// 上传后台素材库后，再换成 /api/public/home-media/<id>（见图片加工替换报告）。
const models = [
  { key: 'a1', name: 'A1', slug: 'carbon-e-bike-klapprad-a1', image: '/api/catalog/products/p-bfaf74b1-dde8-40fb-9ec9-feff67a6c60d/images/01a23c93-2aec-7fca-a181-9eaf9352a2c5' },
  { key: 'l1', name: 'L1', slug: 'carbon-e-bike-klapprad-l1', image: '/api/catalog/products/01a1cfb5-89c8-733d-81a5-fb4f1948c84e/images/01a23c94-4d02-7611-8d3e-1ce7942322aa' },
  { key: 'a1Ultra', name: 'A1 Ultra', slug: 'carbon-e-bike-klapprad-a1-ultra', image: '/images/a1-ultra/a1-ultra-side-transparent-4k.png' },
  { key: 'l1Pro', name: 'L1 Pro', slug: 'carbon-e-bike-klapprad-mittelmotor-l1-pro', image: '/products/l1-pro/hero-black.webp' },
] as const;

export function ModelShowcase({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <>
      <section className="showcase-hero" data-module-id="ALSVID-H01">
        <div className="showcase-hero__copy">
          <p className="showcase-eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="showcase-hero__intro">{t.intro}</p>
          <div className="showcase-hero__actions">
            <a className="button" href="#modelle">{t.ctaModels}</a>
            <Link className="button secondary" href={`/${locale}/e-bikes`}>{t.ctaCompare}</Link>
          </div>
        </div>
        <div className="showcase-hero__media">
          <Image src="/images/a1-ultra/a1-ultra-studio-kv-4k.jpg" alt="ALSVID A1 Ultra" width={1600} height={1000} sizes="(max-width:900px) 92vw, 52vw" priority />
        </div>
      </section>

      <section className="showcase-models" id="modelle" data-module-id="ALSVID-H02">
        <header className="showcase-section-head">
          <h2>{t.modelsTitle}</h2>
          <p>{t.modelsIntro}</p>
        </header>
        <div className="showcase-model-grid">
          {models.map((model) => (
            <article className="showcase-model-card" key={model.key}>
              <Link className="showcase-model-card__media" href={`/${locale}/e-bikes/${model.slug}`}>
                <Image src={model.image} alt={`ALSVID ${model.name}`} width={900} height={640} sizes="(max-width:720px) 88vw, (max-width:1100px) 44vw, 22vw" />
              </Link>
              <div className="showcase-model-card__copy">
                <h3>ALSVID {model.name}</h3>
                <p>{t.taglines[model.key]}</p>
                <Link className="showcase-model-card__link" href={`/${locale}/e-bikes/${model.slug}`}>{t.detail} →</Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="showcase-video" data-module-id="ALSVID-H04">
        <header className="showcase-section-head">
          <h2>{t.videoTitle}</h2>
          <p>{t.videoIntro}</p>
        </header>
        <ShowcaseVideo
          src="/api/public/home-media/01a2c285-f61d-7ac0-9485-6f87cfade89e"
          poster="/api/public/home-media/01a2c285-f94b-77b4-a7f3-94fb3a2fadd2"
          label={t.videoTitle}
        />
      </section>
    </>
  );
}
