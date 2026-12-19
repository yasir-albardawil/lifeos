export type Locale = 'ar' | 'en';
const preferenceKey = 'lifeos.locale';

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function readLocale(storage?: PreferenceStorage): Locale {
    try {
        return storage?.getItem(preferenceKey) === 'en' ? 'en' : 'ar';
    } catch {
        return 'ar';
    }
}

export function storeLocale(storage: PreferenceStorage | undefined, locale: Locale): void {
    try {
        storage?.setItem(preferenceKey, locale);
    } catch {
        // The language switch continues to work when storage is blocked.
    }
}

export const localeDirection = (locale: Locale) => (locale === 'ar' ? 'rtl' : 'ltr');
