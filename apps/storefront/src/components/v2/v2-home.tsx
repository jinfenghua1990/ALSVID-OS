import Link from 'next/link';
import Image from 'next/image';
import type { CatalogProduct, Locale } from '@/lib/alsvid-api';
import { catalogPrice } from '@/lib/format';
import { V2_MODELS, classicHomePath, lowestPrice, v2ProductPath } from '@/lib/v2-models';
import { ShowcaseVideo } from '@/components/showcase-video';
import { v2Copy } from './v2-copy';
import './v2.css';

// 全新设计版首页：摄影优先全幅 hero、四款交替大图、参数大数字、场景双图、
// 视频全幅。价格读已发布商品数据，无报价时只写询价口径，不编造价格。
export function V2Home({ locale, vehicles }: { locale: Locale; vehicles: CatalogProduct[] }) {
  const t = v2Copy[locale];
  const priceBySlug = new Map(vehicles.map((vehicle) => [vehicle.slug, lowestPrice(vehicle.prices)]));
  return (
    <main className="v2" data-design="v2-home">
      <section className="v2-hero">
        <div className="v2-hero__media">
          <Image src="/images/a1-ultra/a1-ultra-europe-street-kv-4k.jpg" alt="ALSVID A1 Ultra" width={2048} height={1152} sizes="100vw" priority fetchPriority="high" placeholder="blur" blurDataURL="data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPScxNidgaGVpZ2h0PSc5Jz48cmVjdCB3aWR0aD0nMTYnIGhlaWdodD0nOScgZmlsbD0nI2U5ZTRkYScvPjwvc3ZnPg==" />
        </div>
        <div className="v2-hero__copy">
          <p className="v2-eyebrow">{t.eyebrow}</p>
          <h1>{t.heroTitle}</h1>
          <p className="v2-hero__intro">{t.heroIntro}</p>
          <div className="v2-hero__actions">
            <a className="v2-cta" href="#v2-models">{t.ctaModels}</a>
            <Link className="v2-cta v2-cta--glass" href={classicHomePath(locale)}>{t.ctaClassic}</Link>
          </div>
        </div>
      </section>

      <section className="v2-models" id="v2-models">
        <header className="v2-section-head">
          <h2>{t.modelsTitle}</h2>
          <p>{t.modelsIntro}</p>
        </header>
        {V2_MODELS.map((model, index) => {
          const price = priceBySlug.get(model.slug);
          return (
            <article className={`v2-model${index % 2 ? ' v2-model--flip' : ''}${model.dark ? ' v2-model--dark' : ''}`} key={model.key}>
              <Link className="v2-model__media" href={v2ProductPath(locale, model.slug)} aria-label={`ALSVID ${model.name}`}>
                <Image src={model.image} alt={`ALSVID ${model.name}`} width={1280} height={800} sizes="(max-width:900px) 100vw, 58vw" />
              </Link>
              <div className="v2-model__copy">
                <h3>ALSVID {model.name}</h3>
                <p>{model.tagline[locale]}</p>
                <span className="v2-model__price">
                  {price ? <>{locale === 'zh' ? <><strong>{catalogPrice(price.unitPrice, price.currency, locale)}</strong> {t.from}</> : <>{t.from} <strong>{catalogPrice(price.unitPrice, price.currency, locale)}</strong></>}</> : t.priceOnRequest}
                </span>
                <Link className="v2-cta v2-cta--dark" href={v2ProductPath(locale, model.slug)}>{t.detail}<span aria-hidden="true"> →</span></Link>
              </div>
            </article>
          );
        })}
      </section>

      <section className="v2-stats" aria-label={t.statsNote}>
        <div className="v2-stats__grid">
          {t.stats.map((stat) => (
            <div className="v2-stat" key={stat.label}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
        <p className="v2-stats__note">{t.statsNote}</p>
      </section>

      <section className="v2-scenes">
        {t.scenes.map((scene) => (
          <Link className="v2-scene" key={scene.href} href={`/${locale}${scene.href}`}>
            <Image src={scene.image} alt={scene.alt} width={1600} height={1200} sizes="(max-width:900px) 100vw, 50vw" />
            <span className="v2-scene__copy">
              <strong>{scene.title}</strong>
              <span className="v2-scene__link">{scene.link}<span aria-hidden="true"> →</span></span>
            </span>
          </Link>
        ))}
      </section>

      <section className="v2-video">
        <header className="v2-section-head">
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
    </main>
  );
}
