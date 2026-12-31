import { HomePosterHero, FoldingSteps } from "./home-interactions";
type HomepageProductBindings = Record<string, string | null>;
type PublishedHomepageProduct = { id: string; productId: string; slug: string; kind: 'vehicle' | 'part'; model?: string; title: string; images?: { url: string }[] };
import { translator, type Locale } from "../../_lib/i18n";
import cupStyles from "../product/cup-holder-product.module.css";
import styles from "./original-home.module.css";
import { optimizedImageProps } from "@/lib/image-src";
import type React from "react";
const HOME_ICON_PATHS: Record<string, React.ReactNode> = {
  battery: <><rect x="2" y="8" width="17" height="9" rx="2"/><path d="M22 11v3M6 11v3M10 11v3M14 11v3"/></>,
  basket: <><path d="M4 9h16l-2 10a2 2 0 0 1-2 1.6H8A2 2 0 0 1 6 19L4 9Z"/><path d="M8 9l3-5M16 9l-3-5M8 13v3M12 13v3M16 13v3"/></>,
  folding: <><path d="M4 18L10 6l4 8 6-6"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="8" r="2"/></>,
  material: <><path d="M12 3l7 9-7 9-7-9 7-9Z"/><path d="M5 12h14M12 3l-3 9 3 9 3-9-3-9Z"/></>,
  safety: <><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z"/><path d="M12 8v6M9 11h6"/></>,
  rack: <><path d="M3 8h18M5 8v4M19 8v4M5 12h14"/><circle cx="7" cy="18" r="2.4"/><circle cx="17" cy="18" r="2.4"/></>,
  mudguard: <><path d="M3 17a9 9 0 0 1 18 0"/><path d="M6 17a6 6 0 0 1 12 0"/><circle cx="12" cy="18" r="1.6"/></>,
  light: <><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></>,
  parts: <><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></>,
};
function HomeIcon({ name }: { name: keyof typeof HOME_ICON_PATHS }) {
  return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}>{HOME_ICON_PATHS[name]}</svg>;
}


export function HomePage({
  myUrl,
  dealerUrl,
  locale = "zh",
  productBindings,
  content,
}: {
  myUrl: string;
  dealerUrl: string;
  locale?: Locale;
  productBindings?: HomepageProductBindings;
  content?: { eyebrow?: string; title?: string; intro?: string; browse?: string; products?: PublishedHomepageProduct[] } | null;
}) {
  const t = translator(locale);
  const detail = (slug: string) => `/${locale}/explore/${slug === 'l1' ? 'l8' : slug === 'accessory-cup-holder' ? 'cup-holder' : slug}`;
  const shopUrl = detail("fc1");
  const catalogAccessoriesUrl = `/${locale}/accessories`;
  return (
    <div
      translate="no"
      id="top"
      className={`${styles.page} ${styles.posterHome}`}
      lang={locale}
      data-home-design="original-migration"
    >
      <HomePosterHero
        productModelId={productBindings?.FC1_HERO ?? null}
        title={content?.title || t("hero.poster_title")}
        tagline={content?.intro || t("hero.poster_tagline")}
        discoverLabel={content?.browse || t("hero.poster_cta")}
        buyLabel={t("hero.poster_buy")}
        buyHref={shopUrl}
        posterAlt={t("hero.poster_alt")}
        modelLabel={t("hero.fc1_details")}
        modelHref={detail("fc1")}
        deliveryNote={t("hero.poster_delivery")}
        categories={[
          {href: detail("fc1"), label: t("platform.fc.title"), image: "/api/public/home-media/01a1dd29-ecec-7153-b087-28defb156707", alt: t("hero.poster_alt")},
          {href: detail("ct"), label: t("platform.ct.title"), image: "/api/public/home-media/01a1dd2a-0370-7021-a8c3-24dd9028a8a4", alt: t("images.city")},
          {href: detail("ft"), label: t("platform.ft.title"), image: "/api/public/home-media/01a1dd2a-0fba-71c9-ad92-0e4a442e0755", alt: t("images.fat")},
          {href: detail("gt"), label: t("platform.gt.title"), image: "/api/public/home-media/01a1dd2a-19f7-7e51-86c8-6cef96e056d2", alt: t("images.touring")},
        ]}
        pauseLabel={t("hero.pause")}
        playLabel={t("hero.play")}
        conceptLabel={t("hero.platform_concept")}
        exploreLabel={t("hero.explore_platform")}
        scrollLabel={t("navigation.products")}
      />
      <section id="platforms" className={styles["section"] + " " + styles["home-product-collection"]} data-home-product-collection data-module-id="ALSVID-H02">
        <span id="featured" className={styles["home-product-anchor"]} aria-hidden="true" />
        <div className={styles["inner"]}>
          <div className={styles["section-head"]}>
            <div>
              <div className={styles["eyebrow"]} style={{ color: "#808783" }}>
                {t("catalog.bikes.models.kicker")}
              </div>
              <h2>{t("catalog.bikes.models.title")}</h2>
            </div>
            <p>{t("catalog.bikes.models.body")}</p>
            <a className={styles["text-link"]} href={`/${locale}/e-bikes`}>{t("catalog.nav.bikes")} <span aria-hidden="true">→</span></a>
          </div>
          <div className={styles["home-product-grid"]}>
            {(content?.products?.length ? content.products.map(product => {
              const fallback = [
                { slug: "carbon-e-bike-klapprad-a1-ultra", code: "A1-ULTRA", name: t("product.model_fc1"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-251d-7afe-8583-32d285c7a0cc", href: detail("fc1"), modelId: productBindings?.FC1_FEATURED ?? productBindings?.FC1_HERO ?? undefined },
                { slug: "carbon-e-bike-klapprad-mittelmotor-l1-pro", code: "L1-PRO", name: t("fc2.model"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-3189-788f-bf7f-6be73fc5042d", href: detail("fc2"), modelId: productBindings?.FC2_LAUNCH ?? undefined },
                { slug: "carbon-e-bike-klapprad-a1", code: "A1", name: t("l7.model"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-3d22-74cd-af41-495699861250", href: detail("l7"), modelId: undefined },
                { slug: "carbon-e-bike-klapprad-l1", code: "L1", name: t("l8.model"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-47f0-7efa-a9cb-a133a3ea76bd", href: detail("l1"), modelId: undefined },
              ].find(item => item.slug === product.slug);
              return {
                ...fallback,
                code: fallback?.code || product.model || product.slug,
                name: product.title || fallback?.name || product.slug,
                image: product.images?.[0]?.url || fallback?.image || "",
                alt: product.title || fallback?.name || product.slug,
                href: `/${locale}/${product.kind === 'part' ? 'products' : 'e-bikes'}/${encodeURIComponent(product.slug || product.id)}`,
                modelId: fallback?.modelId,
              };
            }) : [
              { code: "A1-ULTRA", name: t("product.model_fc1"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-251d-7afe-8583-32d285c7a0cc", alt: t("images.product"), href: detail("fc1"), modelId: productBindings?.FC1_FEATURED ?? productBindings?.FC1_HERO ?? undefined },
              { code: "L1-PRO", name: t("fc2.model"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-3189-788f-bf7f-6be73fc5042d", alt: t("fc2.gallery.alt.side"), href: detail("fc2"), modelId: productBindings?.FC2_LAUNCH ?? undefined },
              { code: "A1", name: t("l7.model"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-3d22-74cd-af41-495699861250", alt: t("l7.gallery.side.alt"), href: detail("l7"), modelId: undefined },
              { code: "L1", name: t("l8.model"), platform: t("platform.fc.title"), image: "/api/public/home-media/01a1dd2a-47f0-7efa-a9cb-a133a3ea76bd", alt: t("l8.gallery.side.alt"), href: detail("l1"), modelId: undefined },
            ]).map(product => (
              <article className={styles["home-product-card"]} key={product.code} data-product-model-id={product.modelId}>
                <a href={product.href} className={styles["home-product-image"]} aria-label={product.name}>
                  {product.image && <img {...optimizedImageProps(product.image, [640, 828], "(max-width:900px) 92vw, 640px")} alt={product.alt} width="1536" height="1024" loading="lazy" />}
                </a>
                <div className={styles["home-product-info"]}>
                  <div className={styles["home-product-meta"]}>
                    <span className={styles["home-product-platform"]}>{product.platform}</span>
                    <span className={styles["home-product-code"]}>{product.code}</span>
                  </div>
                  <h3>{product.name}</h3>
                  <a className={styles["home-product-link"]} href={product.href}>
                    {t("catalog.bikes.models.details")} <span aria-hidden="true">→</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section id="folding" className={styles["fold"]} data-module-id="ALSVID-G03-02">
        <div className={styles["inner"] + " " + styles["fold-grid"]}>
          <div className={styles["fold-copy"]}>
            <div className={styles["eyebrow"]} style={{ color: "#7a827f" }}>
              {t("folding.eyebrow")}
            </div>
            <h2>
              {t("folding.title_first")}
              <br />
              {t("folding.title_second")}
            </h2>
            <p>{t("folding.description")}</p>
            <a className={styles["text-link"]} href={detail("fc1")}>
              {t("folding.discover")}
            </a>
          </div>
          <FoldingSteps
            label={t("folding.aria")}
            steps={[
              {
                number: t("folding.step_1"),
                title: t("folding.riding"),
                description: t("interaction.folding.riding"),
              },
              {
                number: t("folding.step_2"),
                title: t("folding.folding"),
                description: t("interaction.folding.folding"),
              },
              {
                number: t("folding.step_3"),
                title: t("folding.storing"),
                description: t("interaction.folding.storing"),
              },
            ]}
          />
        </div>
      </section>
      <section id="tech" className={styles["section"] + " " + styles["tech"]} data-module-id="ALSVID-H03">
        <div className={styles["inner"]}>
          <div className={styles["section-head"]}>
            <div>
              <div className={styles["eyebrow"]} style={{ color: "#808783" }}>
                {t("technology.eyebrow")}
              </div>
              <h2>
                {t("technology.title_first")}
                <br />
                {t("technology.title_second")}
              </h2>
            </div>
            <p>{t("technology.description")}</p>
          </div>
          <div className={styles["tech-grid"]}>
            <article className={styles["tech-card"]}>
              <div className={styles.motionDetail}><img {...optimizedImageProps("/api/public/home-media/01a1dd2a-607f-7aac-81ce-276933d2f44a", [384], "156px")} alt="" width="156" height="88" loading="lazy" /></div>
              <h3>{t("technology.assist.title")}</h3>
              <p>{t("technology.assist.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("technology-assist")}
                aria-label={t("technology.assist.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["tech-card"]}>
              <div className={styles["tech-icon"]}><HomeIcon name="battery" /></div>
              <h3>{t("technology.battery.title")}</h3>
              <p>{t("technology.battery.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("technology-battery")}
                aria-label={t("technology.battery.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["tech-card"]}>
              <div className={styles["tech-icon"]}><HomeIcon name="folding" /></div>
              <h3>{t("technology.folding.title")}</h3>
              <p>{t("technology.folding.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("technology-folding")}
                aria-label={t("technology.folding.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["tech-card"]}>
              <div className={styles["tech-icon"]}><HomeIcon name="material" /></div>
              <h3>{t("technology.material.title")}</h3>
              <p>{t("technology.material.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("technology-material")}
                aria-label={t("technology.material.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["tech-card"]}>
              <div className={styles["tech-icon"]}><HomeIcon name="safety" /></div>
              <h3>{t("technology.safety.title")}</h3>
              <p>{t("technology.safety.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("technology-safety")}
                aria-label={t("technology.safety.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
          </div>
        </div>
      </section>
      <section
        id="accessories"
        className={styles["accessories"] + " " + styles["section"]}
      >
        <div className={styles["inner"]}>
          <div className={styles["section-head"]}>
            <div>
              <div className={styles["eyebrow"]} style={{ color: "#808783" }}>
                {t("accessories.eyebrow")}
              </div>
              <h2>{t("accessories.title")}</h2>
            </div>
            <p>{t("accessories.description")}</p>
            <a className={styles["text-link"]} href={catalogAccessoriesUrl} data-accessories-catalog-link>
              {t("accessories.browse")}
            </a>
          </div>
          <div id="accessory-categories" className={styles["accessory-grid"]}>
            <article className={styles["accessory"]}>
              <div className={styles["visual"]}><img className={cupStyles.thumbnail} {...optimizedImageProps("/api/public/home-media/01a1dd2a-555e-7218-94fc-dea0b60d6c92", [640, 828], "(max-width:900px) 92vw, 640px")} width={800} height={800} alt={t("cup.black.alt")} loading="lazy" /></div>
              <h3>{t("cup.name")}</h3><p>{t("cup.home.body")}</p>
              <a className={styles.cardLink} href={detail("accessory-cup-holder")} aria-label={t("cup.explore")}>{t("common.learn_more")}</a>
            </article>
            <article className={styles["accessory"]}>
              <div className={styles["visual"]}><HomeIcon name="basket" /></div>
              <h3>{t("accessories.basket.title")}</h3>
              <p>{t("accessories.basket.description")}</p>
              <a
                className={styles.cardLink}
                href={detail("accessory-basket")}
                aria-label={t("accessories.basket.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["accessory"]}>
              <div className={styles["visual"]}><HomeIcon name="rack" /></div>
              <h3>{t("accessories.rack.title")}</h3>
              <p>{t("accessories.rack.description")}</p>
              <a
                className={styles.cardLink}
                href={detail("accessory-rack")}
                aria-label={t("accessories.rack.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["accessory"]}>
              <div className={styles["visual"]}><HomeIcon name="mudguard" /></div>
              <h3>{t("accessories.mudguard.title")}</h3>
              <p>{t("accessories.mudguard.description")}</p>
              <a
                className={styles.cardLink}
                href={detail("accessory-mudguard")}
                aria-label={t("accessories.mudguard.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["accessory"]}>
              <div className={styles["visual"]}><HomeIcon name="light" /></div>
              <h3>{t("accessories.light.title")}</h3>
              <p>{t("accessories.light.description")}</p>
              <a
                className={styles.cardLink}
                href={detail("accessory-light")}
                aria-label={t("accessories.light.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["accessory"]}>
              <div className={styles["visual"]}><HomeIcon name="parts" /></div>
              <h3>{t("accessories.parts.title")}</h3>
              <p>{t("accessories.parts.description")}</p>
              <a
                className={styles.cardLink}
                href={detail("accessory-parts")}
                aria-label={t("accessories.parts.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
          </div>
        </div>
      </section>
      <section id="service" className={styles["service"]}>
        <div className={styles["inner"] + " " + styles["service-grid"]}>
          <img
            className={styles["service-image"]}
            {...optimizedImageProps("/api/public/home-media/01a1dd2a-0370-7021-a8c3-24dd9028a8a4", [828, 1200], "(max-width:900px) 100vw, 828px")}
            alt={t("images.city")}
            width="1536"
            height="1024"
            loading="lazy"
          />
          <div className={styles["service-copy"]}>
            <div className={styles["brandline"]}>
              <h2>{t("services.title")}</h2>
              <a href={myUrl}>{t("brand.my_alsvid")}</a>
            </div>
            <p>{t("services.description")}</p>
            <div className={styles["service-list"]}>
              <a
                className={styles["service-item"]}
                href={`/${locale}/account/vehicles`}
              >
                <b>{t("services.registration.title")}</b>
                <span>{t("services.registration.body")}</span>
              </a>
              <a
                className={styles["service-item"]}
                href={`/${locale}/account/vehicles`}
              >
                <b>{t("services.vehicles.title")}</b>
                <span>{t("services.vehicles.body")}</span>
              </a>
              <a
                className={styles["service-item"]}
                href={`/${locale}/account/vehicles`}
              >
                <b>{t("services.vin.title")}</b>
                <span>{t("services.vin.body")}</span>
              </a>
              <a
                className={styles["service-item"]}
                href={`/${locale}/account/vehicles`}
              >
                <b>{t("services.warranty.title")}</b>
                <span>{t("services.warranty.body")}</span>
              </a>
              <a
                className={styles["service-item"]}
                href={`/${locale}/account/service`}
              >
                <b>{t("services.repair.title")}</b>
                <span>{t("services.repair.body")}</span>
              </a>
              <a
                className={styles["service-item"]}
                href={`/${locale}/services#product-support`}
              >
                <b>{t("services.manuals.title")}</b>
                <span>{t("services.manuals.body")}</span>
              </a>
              <a
                className={styles["service-item"]}
                href={`/${locale}/dealers#dealer-search`}
              >
                <b>{t("services.locations.title")}</b>
                <span>{t("services.locations.body")}</span>
              </a>
            </div>
            <a className={styles["btn-dark"]} href={myUrl}>
              {t("services.open")}
            </a>
          </div>
        </div>
      </section>
      <section id="about" className={styles["about"] + " " + styles["section"]} data-module-id="ALSVID-H04">
        <div className={styles["inner"]}>
          <div className={styles["section-head"]}>
            <div>
              <div className={styles["eyebrow"]} style={{ color: "#808783" }}>
                {t("about.eyebrow")}
              </div>
              <h2>{t("about.title")}</h2>
            </div>
            <a className={styles["text-link"]} href={detail("about-story")}>
              {t("about.more")}
            </a>
          </div>
          <div className={styles["about-grid"]}>
            <article className={styles["about-card"]}>
              <h3>{t("brand.story")}</h3>
              <p>{t("about.story.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("about-story")}
                aria-label={t("brand.story")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["about-card"]}>
              <h3>{t("about.design.title")}</h3>
              <p>{t("about.design.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("about-design")}
                aria-label={t("about.design.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["about-card"]}>
              <h3>{t("about.engineering.title")}</h3>
              <p>{t("about.engineering.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("about-engineering")}
                aria-label={t("about.engineering.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["about-card"]}>
              <h3>{t("about.manufacturing.title")}</h3>
              <p>{t("about.manufacturing.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("about-manufacturing")}
                aria-label={t("about.manufacturing.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
            <article className={styles["about-card"]}>
              <h3>{t("about.news.title")}</h3>
              <p>{t("about.news.body")}</p>
              <a
                className={styles.cardLink}
                href={detail("about-news")}
                aria-label={t("about.news.title")}
              >
                {t("common.learn_more")}
              </a>
            </article>
          </div>
        </div>
      </section>
      <section id="dealer" className={styles["dealer"]}>
        <img
          className={styles["dealer-bg"]}
          {...optimizedImageProps("/api/public/home-media/01a1dd2a-19f7-7e51-86c8-6cef96e056d2", [828, 1200, 1920], "100vw")}
          alt={t("images.touring")}
          width="1536"
          height="1024"
          loading="lazy"
        />
        <div className={styles["dealer-shade"]}></div>
        <div className={styles["copy"]}>
          <div className={styles["eyebrow"]}>{t("dealer.eyebrow")}</div>
          <h2>
            {t("dealer.title_first")}
            <br />
            {t("dealer.title_second")}
          </h2>
          <p>{t("dealer.description")}</p>
          <a className={styles["btn-white"]} href={"/" + locale + "/dealers?apply=1"}>
            {t("dealer.apply")}
          </a>
          <a className={styles["btn-outline"]} href={dealerUrl}>
            {t("dealer.login")}
          </a>
        </div>
      </section>
      <div className={styles["notice"]}>{t("notice")}</div>
    </div>
  );
}
