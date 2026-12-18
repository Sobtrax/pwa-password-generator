import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SYMBOLS,
  SIMILAR_CHARS,
  buildCharsets,
  calculateEntropy,
  generatePassword,
  randomInt,
} from '../js/generator.js';

const ALL_OPTIONS = {
  length: 20,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  customSymbols: DEFAULT_SYMBOLS,
  excludeSimilar: false,
};

// Źródło losowe zwracające po kolei podane wartości i liczące wywołania.
function sequenceSource(values) {
  const source = (array) => {
    array[0] = values[source.calls];
    source.calls++;
    return array;
  };
  source.calls = 0;
  return source;
}

test('hasło ma żądaną długość dla 8, 20 i 64 znaków', () => {
  for (const length of [8, 20, 64]) {
    assert.equal(generatePassword({ ...ALL_OPTIONS, length }).length, length);
  }
});

test('hasło zawiera każdy wybrany zestaw i żadnych znaków spoza puli', () => {
  const options = { ...ALL_OPTIONS, length: 8, customSymbols: '#' };
  const charsets = buildCharsets(options);
  const pool = new Set(charsets.flat());

  for (let i = 0; i < 500; i++) {
    const password = generatePassword(options);
    for (const char of password) {
      assert.ok(pool.has(char), `znak spoza puli: ${char}`);
    }
    for (const charset of charsets) {
      assert.ok([...password].some((char) => charset.includes(char)), 'brak znaku z zestawu');
    }
  }
});

test('pominięcie zestawów usuwa ich znaki z hasła', () => {
  const options = { ...ALL_OPTIONS, uppercase: false, symbols: false, length: 64 };
  for (let i = 0; i < 100; i++) {
    assert.match(generatePassword(options), /^[a-z0-9]+$/);
  }
});

test('pomijanie podobnych znaków działa', () => {
  const options = { ...ALL_OPTIONS, length: 64, excludeSimilar: true };
  const pool = buildCharsets(options).flat();
  for (const char of SIMILAR_CHARS) {
    assert.ok(!pool.includes(char), `pula zawiera ${char}`);
  }
  for (let i = 0; i < 200; i++) {
    const password = generatePassword(options);
    assert.ok(![...password].some((char) => SIMILAR_CHARS.includes(char)), password);
  }
});

test('powtórzone własne symbole są liczone raz', () => {
  const charsets = buildCharsets({
    lowercase: false,
    uppercase: false,
    digits: false,
    symbols: true,
    customSymbols: '!!@@!',
  });
  assert.deepEqual(charsets, [['!', '@']]);
});

test('własne symbole spoza dozwolonej listy lub puste zgłaszają błąd', () => {
  assert.throws(() => buildCharsets({ ...ALL_OPTIONS, customSymbols: 'a!' }));
  assert.throws(() => buildCharsets({ ...ALL_OPTIONS, customSymbols: '' }));
  // Gdy symbole są wyłączone, zawartość pola nie ma znaczenia.
  assert.doesNotThrow(() => buildCharsets({ ...ALL_OPTIONS, symbols: false, customSymbols: 'a' }));
});

test('brak zestawów zgłasza błąd', () => {
  const options = { ...ALL_OPTIONS, lowercase: false, uppercase: false, digits: false, symbols: false };
  assert.throws(() => generatePassword(options), /co najmniej jeden rodzaj/);
});

test('niepoprawna długość zgłasza błąd', () => {
  for (const length of [7, 65, 0, -1, 20.5, '20', NaN, undefined]) {
    assert.throws(() => generatePassword({ ...ALL_OPTIONS, length }), RangeError, String(length));
  }
});

test('randomInt nie wychodzi poza zakres', () => {
  for (const n of [1, 2, 3, 10, 79]) {
    for (let i = 0; i < 2000; i++) {
      const value = randomInt(n);
      assert.ok(Number.isInteger(value) && value >= 0 && value < n, `${value} dla n=${n}`);
    }
  }
});

test('randomInt odrzuca wartości od limit', () => {
  // Dla n = 10: limit = floor(2^32 / 10) * 10 = 4294967290.
  const source = sequenceSource([4294967290, 4294967295, 4294967289]);
  assert.equal(randomInt(10, source), 9); // 4294967289 % 10
  assert.equal(source.calls, 3, 'dwie pierwsze wartości powinny zostać odrzucone');

  // Dla n = 3: limit = 4294967295, więc odrzucona jest tylko największa wartość.
  const source3 = sequenceSource([4294967295, 5]);
  assert.equal(randomInt(3, source3), 2);
  assert.equal(source3.calls, 2);

  // Wartość tuż poniżej limitu jest przyjmowana od razu.
  const accepted = sequenceSource([4294967294]);
  assert.equal(randomInt(3, accepted), 4294967294 % 3);
  assert.equal(accepted.calls, 1);
});

test('randomInt odrzuca niepoprawne n', () => {
  for (const n of [0, -1, 1.5, 2 ** 32 + 1, NaN]) {
    assert.throws(() => randomInt(n), RangeError, String(n));
  }
});

test('entropia zgadza się z małym przykładem policzonym ręcznie', () => {
  // Zestawy {a, b} i {1}, długość 2. Hasła z obu zestawów: a1, 1a, b1, 1b.
  // Wzór: 3^2 - 1^2 - 2^2 + 0^2 = 4, więc log2(4) = 2 bity.
  assert.equal(calculateEntropy(2, [['a', 'b'], ['1']]), 2);

  // Długość 3: 3^3 - 1^3 - 2^3 + 0 = 18 haseł.
  assert.ok(Math.abs(calculateEntropy(3, [['a', 'b'], ['1']]) - Math.log2(18)) < 1e-12);

  // Jeden zestaw: zwykły wzór długość * log2(rozmiar).
  assert.ok(Math.abs(calculateEntropy(8, [[...'abcdefghijklmnopqrstuvwxyz']]) - 8 * Math.log2(26)) < 1e-9);
});

test('entropia domyślnych ustawień jest nieco mniejsza niż długość * log2(pula)', () => {
  const charsets = buildCharsets(ALL_OPTIONS);
  const poolSize = charsets.flat().length; // 26 + 26 + 10 + 17 = 79
  assert.equal(poolSize, 79);
  const entropy = calculateEntropy(20, charsets);
  const upperBound = 20 * Math.log2(poolSize);
  assert.ok(entropy < upperBound && entropy > upperBound - 1, String(entropy));
});
