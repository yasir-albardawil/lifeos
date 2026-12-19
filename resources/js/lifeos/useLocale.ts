import { useEffect, useState } from 'react';
import { localeDirection, readLocale, storeLocale } from './locale';
import type { Locale } from './locale';

function browserStorage() {
    try {
        return typeof window === 'undefined' ? undefined : window.localStorage;
    } catch {
        return undefined;
    }
}

function applyLocale(locale: Locale) {
    document.documentElement.lang = locale;
    document.documentElement.dir = localeDirection(locale);
}

export function useLocale() {
    // Use a stable initial locale for SSR, then restore the browser preference.
    const [locale, setLocale] = useState<Locale>('ar');
    useEffect(() => {
        const preferred = readLocale(browserStorage());
        setLocale(preferred);
        applyLocale(preferred);
    }, []);
    const toggle = () => {
        const next = locale === 'ar' ? 'en' : 'ar';
        setLocale(next);
        applyLocale(next);
        storeLocale(browserStorage(), next);
    };
    return { locale, toggle };
}
