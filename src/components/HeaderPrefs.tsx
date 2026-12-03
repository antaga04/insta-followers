import { dicts, homePath, type Lang } from '../i18n/index.ts';
import { rememberLang } from '../lib/prefs.ts';
import { LangSwitch, ThemeSwitch } from './app/bits.tsx';

/** Theme + language switches in the landing page header. */
export default function HeaderPrefs({ lang }: { lang: Lang }) {
  const t = dicts[lang];
  return (
    <div className="prefs">
      <ThemeSwitch labels={t.prefs} />
      <LangSwitch lang={lang} label={t.prefs.language} onPick={(l) => {
        rememberLang(l);
        if (l !== lang) location.assign(homePath(l));
      }} />
    </div>
  );
}
