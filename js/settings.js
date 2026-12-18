// Odczyt, walidacja i zapis ustawień. Hasło nigdy tu nie trafia:
// zapisujemy wyłącznie pola wymienione w DEFAULT_SETTINGS.

import { DEFAULT_LENGTH, DEFAULT_SYMBOLS, MAX_LENGTH, MIN_LENGTH } from './generator.js';

export const STORAGE_KEY = 'password-generator-settings';

export const DEFAULT_SETTINGS = Object.freeze({
  length: DEFAULT_LENGTH,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  customSymbols: DEFAULT_SYMBOLS,
  excludeSimilar: false,
});

const CUSTOM_SYMBOLS_PATTERN = /^[!@#$%^&*_+=?.:;~\-]{1,20}$/;
const BOOLEAN_KEYS = ['lowercase', 'uppercase', 'digits', 'symbols', 'excludeSimilar'];

/**
 * Zwraca poprawny obiekt ustawień. Każde pole sprawdzamy osobno, więc jedno
 * uszkodzone pole nie kasuje pozostałych ustawień użytkownika.
 */
export function sanitizeSettings(raw) {
  const source = raw !== null && typeof raw === 'object' ? raw : {};
  const settings = { ...DEFAULT_SETTINGS };

  const { length } = source;
  if (Number.isInteger(length) && length >= MIN_LENGTH && length <= MAX_LENGTH) {
    settings.length = length;
  }

  for (const key of BOOLEAN_KEYS) {
    if (typeof source[key] === 'boolean') {
      settings[key] = source[key];
    }
  }

  const { customSymbols } = source;
  if (typeof customSymbols === 'string' && CUSTOM_SYMBOLS_PATTERN.test(customSymbols)) {
    settings.customSymbols = customSymbols;
  }

  return settings;
}

// Sam dostęp do `localStorage` może rzucić wyjątek (np. gdy przeglądarka
// blokuje dane witryn), dlatego pobieramy go dopiero wewnątrz try/catch.
function getStorage(storage) {
  return storage ?? globalThis.localStorage;
}

/**
 * @param {Storage} [storage] magazyn; test może podstawić własny obiekt
 */
export function loadSettings(storage) {
  try {
    const json = getStorage(storage).getItem(STORAGE_KEY);
    if (json === null) {
      return { ...DEFAULT_SETTINGS };
    }
    return sanitizeSettings(JSON.parse(json));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Zapisuje ustawienia. Zwraca false, gdy zapis się nie udał. Aplikacja
 * działa wtedy dalej, ale ustawienia nie przetrwają odświeżenia.
 */
export function saveSettings(settings, storage) {
  try {
    // Zapisujemy tylko oczyszczoną kopię, więc dodatkowe pola się nie przedostaną.
    const json = JSON.stringify(sanitizeSettings(settings));
    getStorage(storage).setItem(STORAGE_KEY, json);
    return true;
  } catch {
    return false;
  }
}
