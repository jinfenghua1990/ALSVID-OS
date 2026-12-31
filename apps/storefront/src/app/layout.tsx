import type { Metadata, Viewport } from 'next';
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

// viewportFit cover: 让 env(safe-area-inset-*) 在 iOS 刘海机上真实生效（粘性栏/胶囊/抽屉避让）。
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#111111' };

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
