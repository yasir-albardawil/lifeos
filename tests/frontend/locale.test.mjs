import assert from 'node:assert/strict';
import test from 'node:test';
import { localeDirection, readLocale, storeLocale } from '../../resources/js/lifeos/locale.ts';

test('Arabic is the default and English switches layout direction', () => {
    assert.equal(readLocale(), 'ar');
    assert.equal(localeDirection('ar'), 'rtl');
    assert.equal(localeDirection('en'), 'ltr');
});

test('language preference survives reloads and can switch back', () => {
    const values = new Map();
    const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
    storeLocale(storage, 'en');
    assert.equal(readLocale(storage), 'en');
    storeLocale(storage, 'ar');
    assert.equal(readLocale(storage), 'ar');
    values.set('lifeos.locale', 'unknown');
    assert.equal(readLocale(storage), 'ar');
});

test('blocked browser storage does not break language switching', () => {
    const storage = {
        getItem() {
            throw new Error('Storage blocked');
        },
        setItem() {
            throw new Error('Storage blocked');
        },
    };
    assert.equal(readLocale(storage), 'ar');
    assert.doesNotThrow(() => storeLocale(storage, 'en'));
});
