export function parseWebsiteProductRoute(pathname) {
  const match = pathname.match(/^\/(zh|en|de)\/explore\/(l7|l1|l8|fc1|fc2|accessory-cup-holder)\/?$/);
  return match ? { lang: match[1], product: match[2] === 'l1' ? 'l8' : match[2] } : null;
}

export function parseUnmigratedWebsiteRoute(pathname) {
  const match = pathname.match(/^\/(zh|en|de)\/.+$/);
  return match && !parseWebsiteProductRoute(pathname) && !parsePublicLocationsRoute(pathname) && !parseDealerPartnershipRoute(pathname) ? { lang: match[1] } : null;
}

export function parseLegacyWebsiteHome(pathname) {
  const match = pathname.match(/^\/(zh|en|de)\/?$/);
  return match ? { lang: match[1] } : null;
}

export function parsePublicLocationsRoute(pathname) {
  const match = pathname.match(/^\/(zh|en|de)\/(dealers\/locations|service-locations)\/?$/);
  return match ? { lang: match[1], kind: match[2] === 'service-locations' ? 'service' : 'sales' } : null;
}

export function parseDealerPartnershipRoute(pathname) {
  const match = pathname.match(/^\/(zh|en|de)\/dealers\/?$/);
  return match ? { lang: match[1] } : null;
}

export function legacyCatalogDestination(pathname, search, hash) {
  const match = pathname.match(/^\/(zh|en|de)\/(bikes|accessories)\/?$/);
  if (!match || (hash && hash !== '#accessories')) return null;
  const source = new URLSearchParams(search);
  if ([...source.keys()].some(key => !['q', 'page'].includes(key))) return null;
  const target = new URLSearchParams();
  if (match[2] === 'accessories' || hash === '#accessories') target.set('kind', 'part');
  for (const key of ['q', 'page']) if (source.has(key)) target.set(key, source.get(key));
  const query = target.toString();
  return `/catalog/${match[1]}${query ? `?${query}` : ''}`;
}
