import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import ar from './locales/ar.json';
import fr from './locales/fr.json';

const LANG_KEY = 'eschool_lang';

export function getStoredLang(): string {
  return localStorage.getItem(LANG_KEY) || 'en';
}

export function setDocumentDir(lang: string) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
    fr: { translation: fr },
  },
  lng: getStoredLang(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

setDocumentDir(i18n.language);

i18n.on('languageChanged', (lng) => {
  localStorage.setItem(LANG_KEY, lng);
  setDocumentDir(lng);
});

export default i18n;
