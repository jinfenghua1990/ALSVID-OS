import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { analyticsConfigFromEnv } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { googleVerification } = analyticsConfigFromEnv(process.env);
  return {
    title: { default: 'ALSVID', template: '%s · ALSVID' },
    description: 'ALSVID lightweight carbon folding e-bikes for urban mobility.',
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  };
}

const LOCALES = new Set(['de', 'en', 'zh']);

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const requested = (await headers()).get('x-alsvid-locale') || 'de';
  const locale = LOCALES.has(requested) ? requested : 'de';
  const { plausibleDomain, plausibleScriptUrl } = analyticsConfigFromEnv(process.env);
  return (
    <html lang={locale}>
      <body>
        {children}
        {plausibleDomain && plausibleScriptUrl && (
          <script defer data-domain={plausibleDomain} src={plausibleScriptUrl} />
        )}
      </body>
    </html>
  );
}
