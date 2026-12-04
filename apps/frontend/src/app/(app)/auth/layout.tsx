import i18next from '@gitroom/react/translation/i18next';
import type { ReactNode } from 'react';
import loadDynamic from 'next/dynamic';
import { cookies } from 'next/headers';
import {
  cookieName,
  defaultNS,
  fallbackLng,
  languages,
} from '@gitroom/react/translation/i18n.config';
import { AttributionComponent } from '@gitroom/frontend/components/auth/attribution.component';
import { LogoTextComponent } from '@gitroom/frontend/components/ui/logo-text.component';
import { MantineWrapper } from '@gitroom/react/helpers/mantine.wrapper';
import { Toaster } from '@gitroom/react/toaster/toaster';
import { AuthTranslations } from './translations';

export const dynamic = 'force-dynamic';

const ReturnUrlComponent = loadDynamic(() => import('./return.url.component'));

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const preferredLanguage = (await cookies()).get(cookieName)?.value;
  const language = preferredLanguage && languages.includes(preferredLanguage)
    ? preferredLanguage
    : fallbackLng;
  await i18next.loadLanguages(language);
  const t = i18next.getFixedT(language);
  const resources = Object.fromEntries(
    [fallbackLng, language].map((locale) => [
      locale,
      { [defaultNS]: i18next.getResourceBundle(locale, defaultNS) },
    ])
  );

  return (
    <MantineWrapper>
      <Toaster />
      <div className="ocoda-auth light">
        <ReturnUrlComponent />
        <AttributionComponent />
        <aside className="ocoda-auth-brand">
          <LogoTextComponent />
          <div className="ocoda-auth-intro">
            <p className="ocoda-auth-headline">
              {t('ocoda_auth_headline', 'AI social media management')}
            </p>
            <p className="ocoda-auth-description">
              {t(
                'ocoda_auth_description',
                'Plan, schedule, and publish across your social channels.'
              )}
            </p>
          </div>
          <div className="ocoda-auth-art" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </aside>
        <main className="ocoda-auth-main">
          <div className="ocoda-auth-form">
            <div className="ocoda-auth-mobile-logo">
              <LogoTextComponent />
            </div>
            <AuthTranslations language={language} resources={resources}>
              <div className="flex">{children}</div>
            </AuthTranslations>
          </div>
        </main>
      </div>
    </MantineWrapper>
  );
}
