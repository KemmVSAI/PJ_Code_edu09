/**
 * i18n — hệ thống song ngữ VI/EN, tự viết (không thêm dependency).
 *
 * - Dịch vụ translate dạng module (translate/t) — dùng được cả trong hook
 *   không chạy trong component context (use-api, use-review-tools…).
 * - Provider + useTranslation() cho React: đổi ngôn ngữ → re-render toàn app.
 * - Persist qua localStorage ("litreview.language"), default VI (đội P-107).
 * - document.documentElement.lang cập nhật theo ngôn ngữ (a11y).
 * - Key bị thiếu → fallback EN → fallback chính key (fail loudly ở console
 *   lần đầu, không crash UI).
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import en from "./locales/en.json";
import vi from "./locales/vi.json";

export type Language = "vi" | "en";

export type TranslationVars = Record<string, string | number>;

const LOCALES: Record<Language, Record<string, unknown>> = {
  vi: vi as unknown as Record<string, unknown>,
  en: en as unknown as Record<string, unknown>,
};

const STORAGE_KEY = "litreview.language";

function readStoredLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") return saved;
  } catch {
    /* localStorage có thể bị chặn — dùng default */
  }
  return "vi";
}

let currentLanguage: Language =
  typeof window === "undefined" ? "vi" : readStoredLanguage();

const listeners = new Set<(lang: Language) => void>();
const missingKeys = new Set<string>();

function lookup(dict: Record<string, unknown>, path: string): unknown {
  let node: unknown = dict;
  for (const part of path.split(".")) {
    if (
      node &&
      typeof node === "object" &&
      part in (node as Record<string, unknown>)
    ) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof node === "string" ? node : undefined;
}

function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name)
      ? String(vars[name])
      : match,
  );
}

/** Translate dùng mọi nơi (kể cả ngoài React). Fallback: ngôn ngữ hiện hành → EN → key. */
export function translate(key: string, vars?: TranslationVars): string {
  const resolved =
    lookup(LOCALES[currentLanguage], key) ?? lookup(LOCALES.en, key) ?? key;
  const value = typeof resolved === "string" ? resolved : key;
  if (value === key && !missingKeys.has(key)) {
    // Không silent-fallback: key thiếu phải thấy được trong console khi dev.
    missingKeys.add(key);
    console.warn(`[i18n] missing translation key: ${key}`);
  }
  return interpolate(value, vars);
}

/** Alias ngắn cho translate — dùng trong hooks/services ngoài component. */
export const t = translate;

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(next: Language): void {
  if (next === currentLanguage) return;
  currentLanguage = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore — preference vẫn áp cho phiên hiện tại */
  }
  document.documentElement.lang = next;
  for (const notify of listeners) notify(next);
}

interface TranslationContextValue {
  t: (key: string, vars?: TranslationVars) => string;
  language: Language;
  setLanguage: (next: Language) => void;
}

const LanguageContext = createContext<TranslationContextValue>({
  t: translate,
  language: currentLanguage,
  setLanguage: () => {},
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(currentLanguage);

  useEffect(() => {
    const notify = (next: Language) => setLanguageState(next);
    listeners.add(notify);
    document.documentElement.lang = currentLanguage;
    return () => {
      listeners.delete(notify);
    };
  }, []);

  const value = useMemo<TranslationContextValue>(
    () => ({ t: translate, language, setLanguage }),
    [language],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation(): TranslationContextValue {
  return useContext(LanguageContext);
}

/** Định dạng ngày theo ngôn ngữ hiện hành (locale-aware — UX guideline "Date Formatting"). */
export function formatDate(
  value: string | Date,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(currentLanguage === "vi" ? "vi-VN" : "en-US", options).format(date);
}

export function formatNumber(value: number): string {
  return value.toLocaleString(currentLanguage === "vi" ? "vi-VN" : "en-US");
}
