import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishedHeaderLinks } from '../src/lib/published-header-links.ts';

const primary = [
  { label: 'Modelle', href: '/de/e-bikes' },
  { label: 'Händler weltweit', href: '/de/dealers' },
  { label: 'Markengeschichte', href: '/de/brand' },
];
const secondary = [{ label: 'Probefahrt', href: '/de/test-ride' }];

test('published labels and anchors update the three fixed destinations in order', () => {
  const configured = [
    { label: ' Marke ', href: '/de/brand/' },
    { label: 'Partner', href: '/www/de/dealers#dealer-search' },
    { label: 'Unsere Bikes', href: '/e-bikes' },
    { label: 'Duplicate', href: '/de/dealers' },
  ];
  assert.deepEqual(publishedHeaderLinks(primary, secondary, configured, 'de', new Set()), {
    primary: [
      { label: 'Unsere Bikes', href: '/de/e-bikes' },
      { label: 'Partner', href: '/de/dealers#dealer-search' },
      { label: 'Marke', href: '/de/brand' },
    ],
    secondary,
  });
});

test('secondary links remain in the folded menu with locale and legal publication checks', () => {
  const configured = [
    { label: 'Buchen', href: '/de/test-ride/' },
    { label: 'Suche', href: '/search?q=ALSVID' },
    { label: 'Wrong language', href: '/www/en/e-bikes' },
    { label: 'Shop', href: 'https://example.com/shop' },
    { label: 'Datenschutz', href: '/legal/datenschutz' },
    { label: 'Unpublished', href: '/de/legal/agb' },
    { label: 'Invalid', href: '//example.com/' },
  ];
  assert.deepEqual(publishedHeaderLinks(primary, secondary, configured, 'de', new Set(['/legal/datenschutz'])), {
    primary,
    secondary: [
      { label: 'Buchen', href: '/de/test-ride' },
      { label: 'Suche', href: '/de/search?q=ALSVID' },
      { label: 'Shop', href: 'https://example.com/shop' },
      { label: 'Datenschutz', href: '/de/legal/datenschutz' },
    ],
  });
});

test('no publication preserves the default navigation', () => {
  assert.deepEqual(publishedHeaderLinks(primary, secondary, [], 'de', new Set()), { primary, secondary });
});
