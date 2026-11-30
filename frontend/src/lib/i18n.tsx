'use client';

/**
 * App-wide language. The choice is stored once and every page, the sidebar and
 * the AI assistant read it from here, so switching language changes the whole
 * interface at once. Translations are hand-written (not machine guesses).
 * Source records from official feeds stay in their original language, so their
 * wording is never altered.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type LanguageGroup = 'indian' | 'international';

export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', group: 'international' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', group: 'indian' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা', group: 'indian' },
  { code: 'mr', label: 'Marathi', native: 'मराठी', group: 'indian' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', group: 'indian' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', group: 'indian' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી', group: 'indian' },
  { code: 'ur', label: 'Urdu', native: 'اردو', group: 'indian' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', group: 'indian' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം', group: 'indian' },
  { code: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ', group: 'indian' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', group: 'indian' },
  { code: 'as', label: 'Assamese', native: 'অসমীয়া', group: 'indian' },
  { code: 'ne', label: 'Nepali', native: 'नेपाली', group: 'indian' },
  { code: 'sa', label: 'Sanskrit', native: 'संस्कृतम्', group: 'indian' },
  { code: 'es', label: 'Spanish', native: 'Español', group: 'international' },
  { code: 'fr', label: 'French', native: 'Français', group: 'international' },
  { code: 'de', label: 'German', native: 'Deutsch', group: 'international' },
  { code: 'pt', label: 'Portuguese', native: 'Português', group: 'international' },
  { code: 'it', label: 'Italian', native: 'Italiano', group: 'international' },
  { code: 'ru', label: 'Russian', native: 'Русский', group: 'international' },
  { code: 'ar', label: 'Arabic', native: 'العربية', group: 'international' },
  { code: 'tr', label: 'Turkish', native: 'Türkçe', group: 'international' },
  { code: 'id', label: 'Indonesian', native: 'Bahasa Indonesia', group: 'international' },
  { code: 'zh', label: 'Chinese (Simplified)', native: '简体中文', group: 'international' },
  { code: 'ja', label: 'Japanese', native: '日本語', group: 'international' },
  { code: 'ko', label: 'Korean', native: '한국어', group: 'international' },
] as const satisfies ReadonlyArray<{ code: string; label: string; native: string; group: LanguageGroup }>;

export type Language = (typeof LANGUAGES)[number]['code'];

const RTL_LANGUAGES = new Set<string>(['ar', 'ur']);
const INDIAN_CODES = new Set<string>(LANGUAGES.filter((l) => l.group === 'indian' && l.code !== 'hi').map((l) => l.code));
const KNOWN_CODES = new Set<string>(LANGUAGES.map((l) => l.code));

const STORAGE_KEY = 'sharvagya_language';

const en = {
  'nav.dashboard': 'Dashboard',
  'nav.events': 'Events',
  'nav.alerts': 'Alerts',
  'nav.analytics': 'Analytics',
  'nav.manage': 'Manage',
  'nav.about': 'About',
  'nav.signOut': 'Sign out',
  'nav.madeBy': 'Made by',
  'common.live': 'Live',
  'common.updated': 'Updated',
  'common.loading': 'Loading…',
  'common.refresh': 'Refresh',
  'common.official': 'Official',
  'common.unverified': 'Not verified',
  'common.openSource': 'Open official source',
  'common.openMaps': 'Open in Google Maps',
  'common.viewDetails': 'View details',
  'common.viewAll': 'View all',
  'common.noData': 'Nothing to show yet.',
  'common.severity': 'Severity',
  'common.location': 'Location',
  'common.country': 'Country',
  'common.type': 'Type',
  'common.source': 'Source',
  'common.time': 'Time',
  'common.justNow': 'just now',
  'common.minAgo': '{n} min ago',
  'common.hrAgo': '{n} h ago',
  'common.dayAgo': '{n} d ago',
  'dash.title': 'Global Overview',
  'dash.subtitle': 'Live picture of verified events worldwide. Updates automatically.',
  'dash.kpi.events24h': 'Events · last 24 h',
  'dash.kpi.countries': 'Countries affected',
  'dash.kpi.alerts': 'Active alerts',
  'dash.kpi.maxSeverity': 'Highest severity',
  'dash.map': 'Live world map',
  'dash.mapHint': 'Only events with exact coordinates are plotted.',
  'dash.latest': 'Newest verified events',
  'dash.empty': 'No verified events in the last 30 days yet. The background crawler checks official feeds every 2 minutes.',
  'dash.autoSync': 'Official feeds are checked automatically every 2 minutes',
  'events.title': 'Events',
  'events.subtitle': 'Search and inspect every verified record with its original source.',
  'events.search': 'Search title, place or source…',
  'events.allSources': 'All sources',
  'events.allCountries': 'All countries',
  'events.allTypes': 'All types',
  'events.showing': 'Showing {shown} of {total}',
  'alerts.title': 'Alerts',
  'alerts.subtitle': 'Risk alerts raised from verified events. Review, acknowledge and resolve.',
  'analytics.title': 'Analytics',
  'analytics.subtitle': 'Risk trends computed from stored verified events.',
  'manage.title': 'Manage',
  'manage.subtitle': 'Your preferences and workspace controls.',
  'manage.preferences': 'Preferences',
  'manage.language': 'Language',
  'manage.languageHint': 'Changes the whole app and the AI assistant. Official source text stays in its original language.',
  'manage.autoRefresh': 'Auto-refresh screens',
  'manage.autoRefreshHint': 'Pages reload the newest data on their own.',
  'manage.interval': 'Screen refresh interval',
  'manage.seconds': '{n} seconds',
  'manage.interests': 'Interest categories',
  'manage.interestsHint': 'Choose what you care about most.',
  'manage.actions': 'Workspace actions',
  'manage.syncNow': 'Sync official feeds now',
  'manage.syncing': 'Syncing…',
  'manage.recompute': 'Recompute risk scores',
  'manage.clearAlerts': 'Clear all alerts',
  'manage.clearData': 'Delete all workspace data',
  'manage.lastSync': 'Last sync',
  'about.title': 'About SHARVAGYA.AI',
  'brief.title': 'Today\'s briefing',
  'brief.subtitle': 'Last 24 hours · verified official sources only',
  'brief.empty': 'No new verified official events in the last 24 hours.',
  'brief.email': 'Email me this briefing every morning',
  'brief.emailHint': 'Sent daily at 07:30 IST (02:00 UTC). Turn it off anytime.',
  'country.profile': 'Country profile',
  'country.open': 'Open country profile',
  'country.timeline': 'Verified events · last 30 days',
  'country.displacement': 'Displacement (UNHCR)',
  'country.refugees': 'Refugees',
  'country.idps': 'Internally displaced',
  'country.asylum': 'Asylum seekers',
  'country.noIndex': 'No verified events in the last 7 days.',
  'map.flat': 'Map',
  'map.globe': '3D globe',
  'nav.verify': 'Fact check',
  'verify.title': 'Fact check',
  'verify.subtitle': 'See what professional fact-checkers published about a claim.',
  'verify.placeholder': 'Type a claim, e.g. NASA confirms 15 days of darkness',
  'verify.search': 'Check',
  'verify.none': 'No published fact-check was found for this claim. That does not mean it is true or false.',
  'verify.claimant': 'Claimed by',
  'verify.rating': 'Rating',
  'verify.note': 'Ratings are the publishers\' own conclusions. SHARVAGYA.AI does not give its own verdict.',
  'country.fires': 'Fire detections (NASA FIRMS)',
  'country.firesHint': 'Satellite heat detections in the last 24 hours, usually vegetation fires.',
  'country.firesHigh': 'High confidence',
  'tg.title': 'Telegram alerts',
  'tg.hint': 'Get new alerts on verified events in Telegram. Only your chat ID is stored.',
  'tg.connect': 'Connect Telegram',
  'tg.waiting': 'Press Start in Telegram, then come back here.',
  'tg.connected': 'Connected',
  'tg.disconnect': 'Disconnect',
  'tg.minPriority': 'Send alerts from',
  'tg.critical': 'Critical only',
  'tg.high': 'High and above',
  'tg.medium': 'Medium and above',
  'tg.fallback': 'Not connected after pressing Start? Copy this message and send it to the bot:',
  'tg.copy': 'Copy message',
  'tg.copied': 'Copied',
  'tg.openBot': 'Open bot',
} as const;

export type TranslationKey = keyof typeof en;

const hi: Record<TranslationKey, string> = {
  'nav.dashboard': 'डैशबोर्ड',
  'nav.events': 'घटनाएँ',
  'nav.alerts': 'अलर्ट',
  'nav.analytics': 'विश्लेषण',
  'nav.manage': 'प्रबंधन',
  'nav.about': 'परिचय',
  'nav.signOut': 'साइन आउट',
  'nav.madeBy': 'निर्माता',
  'common.live': 'लाइव',
  'common.updated': 'अपडेट',
  'common.loading': 'लोड हो रहा है…',
  'common.refresh': 'रीफ़्रेश',
  'common.official': 'आधिकारिक',
  'common.unverified': 'सत्यापित नहीं',
  'common.openSource': 'आधिकारिक स्रोत खोलें',
  'common.openMaps': 'Google Maps में खोलें',
  'common.viewDetails': 'विवरण देखें',
  'common.viewAll': 'सभी देखें',
  'common.noData': 'अभी दिखाने के लिए कुछ नहीं है।',
  'common.severity': 'गंभीरता',
  'common.location': 'स्थान',
  'common.country': 'देश',
  'common.type': 'प्रकार',
  'common.source': 'स्रोत',
  'common.time': 'समय',
  'common.justNow': 'अभी',
  'common.minAgo': '{n} मिनट पहले',
  'common.hrAgo': '{n} घंटे पहले',
  'common.dayAgo': '{n} दिन पहले',
  'dash.title': 'वैश्विक अवलोकन',
  'dash.subtitle': 'दुनिया भर की सत्यापित घटनाओं की लाइव तस्वीर। अपने आप अपडेट होती है।',
  'dash.kpi.events24h': 'घटनाएँ · पिछले 24 घंटे',
  'dash.kpi.countries': 'प्रभावित देश',
  'dash.kpi.alerts': 'सक्रिय अलर्ट',
  'dash.kpi.maxSeverity': 'सर्वोच्च गंभीरता',
  'dash.map': 'लाइव विश्व मानचित्र',
  'dash.mapHint': 'केवल सटीक निर्देशांक वाली घटनाएँ दिखाई गई हैं।',
  'dash.latest': 'नवीनतम सत्यापित घटनाएँ',
  'dash.empty': 'पिछले 30 दिनों में अभी कोई सत्यापित घटना नहीं है। बैकग्राउंड क्रॉलर हर 2 मिनट में आधिकारिक फ़ीड जाँचता है।',
  'dash.autoSync': 'आधिकारिक फ़ीड हर 2 मिनट में अपने आप जाँची जाती हैं',
  'events.title': 'घटनाएँ',
  'events.subtitle': 'हर सत्यापित रिकॉर्ड को उसके मूल स्रोत के साथ खोजें और देखें।',
  'events.search': 'शीर्षक, स्थान या स्रोत खोजें…',
  'events.allSources': 'सभी स्रोत',
  'events.allCountries': 'सभी देश',
  'events.allTypes': 'सभी प्रकार',
  'events.showing': '{total} में से {shown} दिखाए जा रहे हैं',
  'alerts.title': 'अलर्ट',
  'alerts.subtitle': 'सत्यापित घटनाओं से बने जोखिम अलर्ट। समीक्षा करें, स्वीकार करें और हल करें।',
  'analytics.title': 'विश्लेषण',
  'analytics.subtitle': 'संग्रहीत सत्यापित घटनाओं से गणना किए गए जोखिम रुझान।',
  'manage.title': 'प्रबंधन',
  'manage.subtitle': 'आपकी प्राथमिकताएँ और वर्कस्पेस नियंत्रण।',
  'manage.preferences': 'प्राथमिकताएँ',
  'manage.language': 'भाषा',
  'manage.languageHint': 'पूरा ऐप और AI सहायक बदल जाते हैं। आधिकारिक स्रोत का पाठ अपनी मूल भाषा में रहता है।',
  'manage.autoRefresh': 'स्क्रीन अपने आप रीफ़्रेश करें',
  'manage.autoRefreshHint': 'पेज नवीनतम डेटा खुद लोड करते हैं।',
  'manage.interval': 'स्क्रीन रीफ़्रेश अंतराल',
  'manage.seconds': '{n} सेकंड',
  'manage.interests': 'रुचि की श्रेणियाँ',
  'manage.interestsHint': 'चुनें कि आपके लिए सबसे ज़रूरी क्या है।',
  'manage.actions': 'वर्कस्पेस कार्य',
  'manage.syncNow': 'आधिकारिक फ़ीड अभी सिंक करें',
  'manage.syncing': 'सिंक हो रहा है…',
  'manage.recompute': 'जोखिम स्कोर दोबारा गणना करें',
  'manage.clearAlerts': 'सभी अलर्ट हटाएँ',
  'manage.clearData': 'सारा वर्कस्पेस डेटा हटाएँ',
  'manage.lastSync': 'अंतिम सिंक',
  'about.title': 'SHARVAGYA.AI के बारे में',
  'brief.title': 'आज की ब्रीफ़िंग',
  'brief.subtitle': 'पिछले 24 घंटे · केवल सत्यापित आधिकारिक स्रोत',
  'brief.empty': 'पिछले 24 घंटों में कोई नई सत्यापित आधिकारिक घटना नहीं।',
  'brief.email': 'यह ब्रीफ़िंग मुझे हर सुबह ईमेल करें',
  'brief.emailHint': 'रोज़ 07:30 IST (02:00 UTC) पर भेजी जाती है। कभी भी बंद करें।',
  'country.profile': 'देश प्रोफ़ाइल',
  'country.open': 'देश प्रोफ़ाइल खोलें',
  'country.timeline': 'सत्यापित घटनाएँ · पिछले 30 दिन',
  'country.displacement': 'विस्थापन (UNHCR)',
  'country.refugees': 'शरणार्थी',
  'country.idps': 'आंतरिक रूप से विस्थापित',
  'country.asylum': 'शरण चाहने वाले',
  'country.noIndex': 'पिछले 7 दिनों में कोई सत्यापित घटना नहीं।',
  'map.flat': 'मानचित्र',
  'map.globe': '3D ग्लोब',
  'nav.verify': 'फ़ैक्ट चेक',
  'verify.title': 'फ़ैक्ट चेक',
  'verify.subtitle': 'देखें कि पेशेवर फ़ैक्ट-चेकर्स ने किसी दावे के बारे में क्या प्रकाशित किया।',
  'verify.placeholder': 'कोई दावा लिखें, जैसे NASA ने 15 दिन अंधेरे की पुष्टि की',
  'verify.search': 'जाँचें',
  'verify.none': 'इस दावे पर कोई प्रकाशित फ़ैक्ट-चेक नहीं मिला। इसका अर्थ यह नहीं कि यह सच या झूठ है।',
  'verify.claimant': 'दावा करने वाला',
  'verify.rating': 'रेटिंग',
  'verify.note': 'रेटिंग प्रकाशकों के अपने निष्कर्ष हैं। SHARVAGYA.AI अपना फ़ैसला नहीं देता।',
  'country.fires': 'आग का पता (NASA FIRMS)',
  'country.firesHint': 'पिछले 24 घंटों में उपग्रह से मिली गर्मी, आमतौर पर वनस्पति की आग।',
  'country.firesHigh': 'उच्च विश्वसनीयता',
  'tg.title': 'टेलीग्राम अलर्ट',
  'tg.hint': 'सत्यापित घटनाओं के नए अलर्ट टेलीग्राम पर पाएँ। केवल आपकी चैट ID सहेजी जाती है।',
  'tg.connect': 'टेलीग्राम जोड़ें',
  'tg.waiting': 'टेलीग्राम में Start दबाएँ, फिर यहाँ लौटें।',
  'tg.connected': 'जुड़ा हुआ',
  'tg.disconnect': 'हटाएँ',
  'tg.minPriority': 'अलर्ट भेजें',
  'tg.critical': 'केवल गंभीर',
  'tg.high': 'उच्च और ऊपर',
  'tg.medium': 'मध्यम और ऊपर',
  'tg.fallback': 'Start दबाने के बाद भी नहीं जुड़ा? यह संदेश कॉपी करके बॉट को भेजें:',
  'tg.copy': 'संदेश कॉपी करें',
  'tg.copied': 'कॉपी हो गया',
  'tg.openBot': 'बॉट खोलें',
};

export const TRANSLATION_KEYS = Object.keys(en) as TranslationKey[];

const PLACEHOLDER_RE = /\{[a-z]+\}/g;

/** Convert an ordered string list into a dictionary, rejecting broken rows
 * (wrong length or missing {placeholders}) so a bad translation can never
 * show garbled text: such keys simply fall back to English. */
function toDictionary(rows: string[] | undefined): Partial<Record<TranslationKey, string>> {
  if (!rows) return {};
  const dictionary: Partial<Record<TranslationKey, string>> = {};
  TRANSLATION_KEYS.forEach((key, index) => {
    const value = rows[index];
    const expected = (en[key].match(PLACEHOLDER_RE) || []).sort().join();
    if (typeof value === 'string' && value.trim() && (value.match(PLACEHOLDER_RE) || []).sort().join() === expected) {
      dictionary[key] = value;
    }
  });
  return dictionary;
}

const loaded: Partial<Record<string, Partial<Record<TranslationKey, string>>>> = { en, hi };

async function loadDictionary(code: string): Promise<Partial<Record<TranslationKey, string>>> {
  if (loaded[code]) return loaded[code]!;
  const locales = INDIAN_CODES.has(code) ? await import('@/locales/indian') : await import('@/locales/international');
  const dictionary = toDictionary(locales.default[code]);
  loaded[code] = dictionary;
  return dictionary;
}

type I18nContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  locale: string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function readStoredLanguage(): Language {
  try {
    const value = localStorage.getItem(STORAGE_KEY) || '';
    return (KNOWN_CODES.has(value) ? value : 'en') as Language;
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');
  const [dictionary, setDictionary] = useState<Partial<Record<TranslationKey, string>>>(en);

  useEffect(() => {
    setLanguageState(readStoredLanguage());
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadDictionary(language)
      .then((next) => !cancelled && setDictionary(next))
      .catch(() => !cancelled && setDictionary(en));
    document.documentElement.lang = language;
    document.documentElement.dir = RTL_LANGUAGES.has(language) ? 'rtl' : 'ltr';
    return () => {
      cancelled = true;
    };
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable: language still applies for this visit
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      let text = dictionary[key] ?? en[key] ?? key;
      if (vars) {
        for (const [name, value] of Object.entries(vars)) text = text.replace(`{${name}}`, String(value));
      }
      return text;
    },
    [dictionary],
  );

  const value = useMemo(() => ({ language, setLanguage, t, locale: language }), [language, setLanguage, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside LanguageProvider');
  return context;
}

/** "5 min ago" style relative time in the active language. */
export function useTimeAgo() {
  const { t } = useI18n();
  return useCallback(
    (value?: string | null) => {
      if (!value) return '';
      const time = new Date(value).getTime();
      if (Number.isNaN(time)) return '';
      const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
      if (minutes < 1) return t('common.justNow');
      if (minutes < 60) return t('common.minAgo', { n: minutes });
      const hours = Math.round(minutes / 60);
      if (hours < 48) return t('common.hrAgo', { n: hours });
      return t('common.dayAgo', { n: Math.round(hours / 24) });
    },
    [t],
  );
}
