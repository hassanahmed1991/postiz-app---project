'use client';
import { FC, useEffect } from 'react';
import { useTranslationSettings } from '@gitroom/react/translation/get.transation.service.client';

export const HtmlComponent: FC = () => {
  const settings = useTranslationSettings();
  useEffect(() => {
    const applyLanguage = (language: string) => {
      document.documentElement.lang = language;
      document.documentElement.dir = settings.dir(language);
    };
    settings.on('languageChanged', applyLanguage);
    return () => {
      settings.off('languageChanged', applyLanguage);
    };
  }, [settings]);

  return null;
};
