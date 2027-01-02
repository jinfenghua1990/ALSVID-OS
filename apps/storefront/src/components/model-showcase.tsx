import Link from 'next/link';
import Image from 'next/image';
import type { Locale } from '@/lib/alsvid-api';
import { ShowcaseVideo } from '@/components/showcase-video';

// 首页第一块（独立站摄影优先语言）：摄影优先全幅 hero、四款产品瓷砖、
// 参数大数字带、场景双图、视频全幅。代码侧固定版式，不依赖 CMS 快照，
// 保证首屏永远有标题、CTA 与四款车型入口。
// 文案只写已确认口径：中国直发、申请报价；大数字只用四款共同的已发布
// 公开参数（20 Zoll / 250 W / 25 km/h，重量取已发布最小值并标注「ab」），
// 不写价格、不编造参数与售后网络承诺。

const copy = {
  de: {
    eyebrow: 'ALSVID Carbon-E-Falträder',
    title: 'Falten. Fahren. Freiheit.',
    intro: 'Leichte Carbon-Klappräder mit Elektroantrieb – kompakt gefaltet für Bahn, Büro und Kofferraum. Versand direkt aus China, unverbindliche Bestellanfrage mit Angebot.',
    ctaModels: 'Modelle entdecken',
    ctaCompare: 'Alle E-Bikes ansehen',
    modelsTitle: 'Vier Modelle, ein Anspruch',
    modelsIntro: 'Vom kompakten Stadtflitzer bis zum Flaggschiff – finden Sie das Faltrad, das zu Ihrem Alltag passt.',
    detail: 'Mehr erfahren',
    stats: [
      { value: '20″', label: 'Laufradgröße' },
      { value: '250 W', label: 'Nennleistung' },
      { value: '25 km/h', label: 'Unterstützung' },
      { value: 'ab 14,5 kg', label: 'Gewicht' },
    ],
    statsNote: 'Veröffentlichte Modelldaten; Details je Modell auf der Produktseite.',
    scenes: [
      { title: 'Die Stadt gehört dir.', link: 'Marke entdecken', href: '/brand', image: '/images/a1-ultra/a1-ultra-studio-kv-4k.jpg', alt: 'ALSVID A1 Ultra' },
      { title: 'Carbon. Kompakt gefaltet.', link: 'Modelle vergleichen', href: '/e-bikes#model-comparison', image: '/images/a1-ultra/a1-ultra-tech-beam-kv-4k.jpg', alt: 'ALSVID A1 Ultra' },
    ],
    videoTitle: 'ALSVID in Bewegung',
    videoIntro: 'Falten, einsteigen, losfahren – der Alltag mit einem ALSVID Carbon-E-Faltrad.',
    videoPause: 'Video pausieren', videoPlay: 'Video abspielen',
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
    intro: 'Lightweight carbon folding e-bikes – compact for trains, office and car boot. Ships directly from China, non-binding order request with quote.',
    ctaModels: 'Explore the models',
    ctaCompare: 'View all e-bikes',
    modelsTitle: 'Four models, one standard',
    modelsIntro: 'From the compact city runabout to the flagship – find the folding bike that fits your day.',
    detail: 'Explore details',
    stats: [
      { value: '20″', label: 'Wheel size' },
      { value: '250 W', label: 'Rated power' },
      { value: '25 km/h', label: 'Assist speed' },
      { value: 'from 14.5 kg', label: 'Weight' },
    ],
    statsNote: 'Published model data; see each product page for details.',
    scenes: [
      { title: 'The city is yours.', link: 'Discover the brand', href: '/brand', image: '/images/a1-ultra/a1-ultra-studio-kv-4k.jpg', alt: 'ALSVID A1 Ultra' },
      { title: 'Carbon. Folds compact.', link: 'Compare models', href: '/e-bikes#model-comparison', image: '/images/a1-ultra/a1-ultra-tech-beam-kv-4k.jpg', alt: 'ALSVID A1 Ultra' },
    ],
    videoTitle: 'ALSVID in motion',
    videoIntro: 'Fold it, carry it, ride it – everyday life with an ALSVID carbon folding e-bike.',
    videoPause: 'Pause video', videoPlay: 'Play video',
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
    intro: '轻量碳纤维折叠电助力车，折叠紧凑，地铁、办公室、后备箱都放得下。中国直发，非约束性订购申请，确认报价后再决定。',
    ctaModels: '查看四款车型',
    ctaCompare: '浏览全部整车',
    modelsTitle: '四款车型，一个标准',
    modelsIntro: '从紧凑城市款到旗舰款，找到适合你日常的那一辆。',
    detail: '查看详情',
    stats: [
      { value: '20″', label: '轮径' },
      { value: '250 W', label: '额定功率' },
      { value: '25 km/h', label: '助力速度' },
      { value: '14.5 kg 起', label: '整车重量' },
    ],
    statsNote: '已发布车型数据；各车型详情见产品页。',
    scenes: [
      { title: '城市，由你穿行。', link: '了解品牌', href: '/brand', image: '/images/a1-ultra/a1-ultra-studio-kv-4k.jpg', alt: 'ALSVID A1 Ultra' },
      { title: '碳纤维，紧凑折叠。', link: '车型对比', href: '/e-bikes#model-comparison', image: '/images/a1-ultra/a1-ultra-tech-beam-kv-4k.jpg', alt: 'ALSVID A1 Ultra' },
    ],
    videoTitle: 'ALSVID 骑行瞬间',
    videoIntro: '折叠、拎起、出发——ALSVID 碳纤维折叠电助力车的日常。',
    videoPause: '暂停视频', videoPlay: '播放视频',
    taglines: {
      a1: '碳纤维折叠的紧凑入门款',
      l1: '轻巧灵活的城市款',
      a1Ultra: '低跨点旗舰款',
      l1Pro: '中置电机，长距离更从容',
    },
  },
};

// 四款卡片图必须与车型对版：A1=X7、L1=X8 蓝、A1 Ultra=灰紫 KV、L1 Pro=X5 紫 ALSVID 原图。
// A1/L1 先引用详情页同款目录图（工厂原图，车型正确）；加工好的统一画布 WebP
// 上传后台素材库后，再换成 /api/public/home-media/<id>（见图片加工替换报告）。
// L1 Pro 素材库同图素材线上 404，改用随仓库发布的 hero-purple-alsvid.webp
// （app/products 下路由出图，见 image-data.ts）；hero-purple.webp 是 Q.ik 字样勿用。
const models = [
  { key: 'a1', name: 'A1', slug: 'carbon-e-bike-klapprad-a1', image: '/api/catalog/products/p-bfaf74b1-dde8-40fb-9ec9-feff67a6c60d/images/01a23c93-2aec-7fca-a181-9eaf9352a2c5' },
  { key: 'l1', name: 'L1', slug: 'carbon-e-bike-klapprad-l1', image: '/api/catalog/products/01a1cfb5-89c8-733d-81a5-fb4f1948c84e/images/01a23c94-4d02-7611-8d3e-1ce7942322aa' },
  { key: 'a1Ultra', name: 'A1 Ultra', slug: 'carbon-e-bike-klapprad-a1-ultra', image: '/images/a1-ultra/a1-ultra-side-transparent-4k.png' },
  { key: 'l1Pro', name: 'L1 Pro', slug: 'carbon-e-bike-klapprad-mittelmotor-l1-pro', image: '/products/l1-pro/hero-purple-alsvid.webp' },
] as const;

export function ModelShowcase({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <>
      <section className="showcase-hero" data-module-id="ALSVID-H01">
        <div className="showcase-hero__media">
          <Image src="/images/a1-ultra/a1-ultra-europe-street-kv-4k.jpg" alt="ALSVID A1 Ultra" width={2048} height={1152} sizes="100vw" priority fetchPriority="high" placeholder="blur" blurDataURL="data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScxNidgaGVpZ2h0PSc5Jz48cmVjdCB3aWR0aD0nMTYnIGhlaWdodD0nOScgZmlsbD0nI2U5ZTRkYScvPjwvc3ZnPg==" />
        </div>
        <div className="showcase-hero__copy">
          <p className="showcase-eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="showcase-hero__intro">{t.intro}</p>
          <div className="showcase-hero__actions">
            <a className="button showcase-cta" href="#modelle">{t.ctaModels}</a>
            <Link className="button secondary showcase-cta showcase-cta--glass" href={`/${locale}/e-bikes`}>{t.ctaCompare}</Link>
          </div>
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
              <Link className="showcase-model-card__media" href={`/${locale}/e-bikes/${model.slug}`} aria-label={`ALSVID ${model.name}`}>
                <Image src={model.image} alt={`ALSVID ${model.name}`} width={900} height={640} sizes="(max-width:720px) 88vw, 44vw" />
              </Link>
              <div className="showcase-model-card__copy">
                <h3>ALSVID {model.name}</h3>
                <p>{t.taglines[model.key]}</p>
                <Link className="showcase-model-card__link" href={`/${locale}/e-bikes/${model.slug}`}>{t.detail}<span aria-hidden="true"> →</span></Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="showcase-stats" data-module-id="ALSVID-H03" aria-label={t.statsNote}>
        <div className="showcase-stats__grid">
          {t.stats.map((stat) => (
            <div className="showcase-stat" key={stat.label}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
        <p className="showcase-stats__note">{t.statsNote}</p>
      </section>

      <section className="showcase-scenes" data-module-id="ALSVID-H04">
        {t.scenes.map((scene) => (
          <Link className="showcase-scene" key={scene.href} href={`/${locale}${scene.href}`}>
            <Image src={scene.image} alt={scene.alt} width={2048} height={1152} sizes="(max-width:900px) 100vw, 50vw" />
            <span className="showcase-scene__copy">
              <strong>{scene.title}</strong>
              <span className="showcase-scene__link">{scene.link}<span aria-hidden="true"> →</span></span>
            </span>
          </Link>
        ))}
      </section>

      <section className="showcase-video" data-module-id="ALSVID-H04">
        <header className="showcase-section-head showcase-section-head--dark">
          <h2>{t.videoTitle}</h2>
          <p>{t.videoIntro}</p>
        </header>
        <ShowcaseVideo
          src="/api/public/home-media/01a2c285-f61d-7ac0-9485-6f87cfade89e"
          poster="/api/public/home-media/01a2c285-f94b-77b4-a7f3-94fb3a2fadd2"
          label={t.videoTitle}
          pauseLabel={t.videoPause}
          playLabel={t.videoPlay}
        />
      </section>
    </>
  );
}
