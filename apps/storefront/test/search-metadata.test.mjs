import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeSearchMetadata, vehicleSearchLanguages, vehicleSearchTitle } from '../src/lib/seo.ts';

test('German homepage replaces the old slogan title without overriding custom CMS copy', () => {
  const tagline = 'Für Freiheit entwickelt';
  const metadata = (title, description) => homeSearchMetadata('de', title, description, tagline, '');
  assert.equal(metadata('ALSVID — Für Freiheit entwickelt').title, 'Carbon-E-Falträder');
  assert.equal(metadata(undefined).title, 'Carbon-E-Falträder');
  assert.match(metadata(undefined, ' ').description, /Carbon-E-Bikes von ALSVID/);
  assert.deepEqual(metadata('Pendler-E-Bikes | ALSVID', 'Individueller Text'), {
    title: 'Pendler-E-Bikes', description: 'Individueller Text',
  });
  assert.equal(homeSearchMetadata('en', undefined, undefined, 'Engineered for freedom', '').title, 'Engineered for freedom');
});

test('vehicle hreflang excludes unavailable languages and only defaults to German when available', () => {
  const origin = 'https://www.alsvidbike.com';
  assert.deepEqual(vehicleSearchLanguages(origin, 'a1 ultra', ['en', 'fr']), {
    en: origin + '/en/e-bikes/a1%20ultra',
  });
  assert.deepEqual(vehicleSearchLanguages(origin, 'a1', new Set(['zh','de'])), {
    de: origin + '/de/e-bikes/a1',
    zh: origin + '/zh/e-bikes/a1',
    'x-default': origin + '/de/e-bikes/a1',
  });
});

test('vehicle titles use the brand once', () => {
  assert.deepEqual(vehicleSearchTitle('ALSVID A1 Ultra · ALSVID'), { absolute: 'ALSVID A1 Ultra' });
  assert.equal(vehicleSearchTitle('A1 Ultra | ALSVID'), 'A1 Ultra');
});
