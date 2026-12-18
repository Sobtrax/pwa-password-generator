import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  loadSettings,
  sanitizeSettings,
  saveSettings,
} from '../js/settings.js';

// Prosta atrapa localStorage przechowująca dane w obiekcie Map.
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

const brokenStorage = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
};

const CUSTOM = {
  length: 32,
  lowercase: true,
  uppercase: false,
  digits: true,
  symbols: true,
  customSymbols: '#@!',
  excludeSimilar: true,
};

test('brak zapisanych ustawień daje wartości domyślne', () => {
  assert.deepEqual(loadSettings(memoryStorage()), DEFAULT_SETTINGS);
});

test('zapisane ustawienia wracają po odczycie', () => {
  const storage = memoryStorage();
  assert.equal(saveSettings(CUSTOM, storage), true);
  assert.deepEqual(loadSettings(storage), CUSTOM);
});

test('uszkodzony JSON daje wartości domyślne', () => {
  for (const json of ['{', 'nie json', '', 'null', '42', '"tekst"', '[]']) {
    const storage = memoryStorage({ [STORAGE_KEY]: json });
    assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS, json);
  }
});

test('pola o złym typie lub zakresie dostają wartości domyślne', () => {
  const settings = sanitizeSettings({
    length: 200,
    lowercase: 'tak',
    uppercase: false,
    digits: 1,
    symbols: null,
    customSymbols: 'abc',
    excludeSimilar: true,
  });
  assert.deepEqual(settings, {
    ...DEFAULT_SETTINGS,
    uppercase: false,
    excludeSimilar: true,
  });
});

test('długość musi być liczbą całkowitą od 8 do 64', () => {
  for (const length of [7, 65, 12.5, '20', NaN, Infinity, null]) {
    assert.equal(sanitizeSettings({ length }).length, DEFAULT_SETTINGS.length, String(length));
  }
  assert.equal(sanitizeSettings({ length: 8 }).length, 8);
  assert.equal(sanitizeSettings({ length: 64 }).length, 64);
});

test('własne symbole muszą mieć od 1 do 20 dozwolonych znaków', () => {
  for (const customSymbols of ['', '!'.repeat(21), 'a', '<>', 5]) {
    assert.equal(sanitizeSettings({ customSymbols }).customSymbols, DEFAULT_SETTINGS.customSymbols);
  }
  assert.equal(sanitizeSettings({ customSymbols: '-' }).customSymbols, '-');
});

test('zapis pomija pola spoza ustawień, np. hasło', () => {
  const storage = memoryStorage();
  saveSettings({ ...CUSTOM, password: 'tajne-haslo-123' }, storage);
  const saved = storage.data.get(STORAGE_KEY);
  assert.ok(!saved.includes('tajne-haslo-123'));
  assert.deepEqual(Object.keys(JSON.parse(saved)).sort(), Object.keys(DEFAULT_SETTINGS).sort());
  assert.equal(storage.data.size, 1, 'zapis używa tylko jednego klucza');
});

test('niedostępny localStorage nie przerywa działania', () => {
  assert.deepEqual(loadSettings(brokenStorage), DEFAULT_SETTINGS);
  assert.equal(saveSettings(CUSTOM, brokenStorage), false);
});

test('brak localStorage w środowisku (Node) nie przerywa działania', () => {
  // W Node.js globalThis.localStorage zwykle nie istnieje.
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test('odczyt zwraca kopię, a nie zamrożony obiekt domyślny', () => {
  const settings = loadSettings(memoryStorage());
  settings.length = 30;
  assert.equal(DEFAULT_SETTINGS.length, 20);
});
