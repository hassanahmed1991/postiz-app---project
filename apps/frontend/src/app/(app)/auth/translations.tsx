'use client';

import { createInstance, type Resource } from 'i18next';
import { useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { defaultNS, fallbackLng } from '@gitroom/react/translation/i18n.config';

export function AuthTranslations({
  language,
  resources,
  children,
}: {
  language: string;
  resources: Resource;
  children: ReactNode;
}) {
  const [translations] = useState(() => {
    const instance = createInstance();
    void instance.init({
      defaultNS,
      fallbackLng,
      initAsync: false,
      lng: language,
      resources,
      interpolation: { escapeValue: false },
    });
    return instance;
  });

  return <I18nextProvider i18n={translations}>{children}</I18nextProvider>;
}
