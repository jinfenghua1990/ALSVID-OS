import assert from 'node:assert/strict';
import test from 'node:test';
import { optimizedImageProps } from '../src/lib/image-src.ts';
import { buildSocialMetadata, vehicleSearchDescription } from '../src/lib/seo.ts';
import { demoteSnapshotMedia, prepareLayoutSnapshot } from '../src/lib/layout-snapshot.ts';

test('optimizedImageProps routes same-origin media through the image optimizer', () => {
  const props = optimizedImageProps('/api/public/cms-media/abc');
  assert.equal(props.src, '/_next/image?url=%2Fapi%2Fpublic%2Fcms-media%2Fabc&w=1920&q=75');
  assert.match(props.srcSet, /w=828&q=75 828w/);
  assert.match(props.srcSet, /w=1200&q=75 1200w/);
  assert.equal(props.sizes, '100vw');
});

test('optimizedImageProps leaves external and token-bearing URLs untouched', () => {
  assert.deepEqual(optimizedImageProps('https://example.com/a.png'), { src: 'https://example.com/a.png' });
  assert.deepEqual(optimizedImageProps('/api/public/cms-media/abc?token=x'), { src: '/api/public/cms-media/abc?token=x' });
  assert.deepEqual(optimizedImageProps('//cdn.example.com/a.png'), { src: '//cdn.example.com/a.png' });
});

test('vehicleSearchDescription differentiates models sharing one template description', () => {
  const template = '20-Zoll-Carbon-Faltrad mit 250-W-Hinterradnabenmotor.';
  assert.equal(
    vehicleSearchDescription('ALSVID A1 E-Bike Faltrad', template),
    `ALSVID A1 E-Bike Faltrad – ${template}`,
  );
  assert.equal(vehicleSearchDescription('ALSVID A1', 'ALSVID A1 ist leicht.'), 'ALSVID A1 ist leicht.');
  assert.equal(vehicleSearchDescription('ALSVID A1', ''), '');
});

test('buildSocialMetadata emits og:image alt and default KV dimensions', () => {
  const social = buildSocialMetadata({
    siteUrl: 'https://www.alsvidbike.com', locale: 'de', path: '', title: 'Carbon-E-Falträder',
  });
  assert.equal(social.openGraph.images[0].width, 3840);
  assert.equal(social.openGraph.images[0].height, 2160);
  assert.ok(social.openGraph.images[0].alt.includes('Carbon-E-Falträder'));
  const product = buildSocialMetadata({
    siteUrl: 'https://www.alsvidbike.com', locale: 'de', path: '/e-bikes/x',
    title: 'ALSVID A1', imageUrl: 'https://www.alsvidbike.com/_next/image?url=a&w=1200&q=75', imageAlt: 'ALSVID A1',
  });
  assert.equal(product.openGraph.images[0].alt, 'ALSVID A1');
  assert.equal(product.openGraph.images[0].width, undefined);
});

test('demoteSnapshotMedia lazies snapshot images and drops fetchpriority', () => {
  const html = '<img class="kv" fetchpriority="high" src="/images/kv.jpg" width="3840" height="2160">'
    + '<img src="/a.webp" loading="eager">'
    + '<video src="/v.mp4" preload="metadata"></video>'
    + '<video src="/v2.mp4" autoplay muted></video>';
  const out = demoteSnapshotMedia(html);
  assert.ok(!out.includes('fetchpriority'));
  // 站内光栅图改走优化器响应式档位，不再原图直出
  assert.match(out, /<img[^>]*loading="lazy"[^>]*src="\/_next\/image\?url=%2Fimages%2Fkv\.jpg&w=1920&q=75" srcset="[^"]*w=640&q=75 640w/);
  assert.ok(!out.includes('src="/images/kv.jpg"'));
  assert.ok(!out.includes('loading="eager"'));
  assert.match(out, /<video src="\/v\.mp4" preload="none">/);
  assert.match(out, /<video src="\/v2\.mp4" autoplay muted>/);
});

test('prepareLayoutSnapshot only demotes media for the visitor homepage', () => {
  const html = '<section id="platforms"><p>models</p></section><img fetchpriority="high" src="/images/kv.jpg">';
  const visitor = prepareLayoutSnapshot(html, 'de', { hideDuplicateModelSection: true });
  assert.ok(!visitor.includes('fetchpriority'));
  assert.ok(!visitor.includes('platforms'));
  const preview = prepareLayoutSnapshot(html, 'de');
  assert.ok(preview.includes('fetchpriority="high"'));
  assert.ok(preview.includes('platforms'));
});
