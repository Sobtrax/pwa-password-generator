// Czysta logika generatora haseł. Moduł nie korzysta z DOM, dzięki czemu
// można go testować w Node.js tak samo jak w przeglądarce.

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 64;
export const DEFAULT_LENGTH = 20;
export const DEFAULT_SYMBOLS = '!@#$%^&*_+=?.:;~-';

// Znaki, które łatwo pomylić przy przepisywaniu hasła.
export const SIMILAR_CHARS = 'Il1O0o';

const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';

// Własne symbole muszą pochodzić z domyślnej listy. Dzięki temu zestawy znaków
// są rozłączne, a na tym opiera się wzór na entropię.
const ALLOWED_SYMBOLS_PATTERN = /^[!@#$%^&*_+=?.:;~\-]{1,20}$/;

// Przy rozsądnych ustawieniach poprawne hasło trafia się prawie zawsze w kilku
// pierwszych próbach. Limit chroni tylko przed nieskończoną pętlą.
const MAX_ATTEMPTS = 10_000;

const UINT32_RANGE = 2 ** 32;

function cryptoRandomSource(array) {
  return crypto.getRandomValues(array);
}

/**
 * Zwraca losową liczbę całkowitą z przedziału [0, n - 1].
 *
 * Samo `wartość % n` faworyzowałoby małe wyniki, gdy 2^32 nie dzieli się
 * przez n. Dlatego odrzucamy wartości z niepełnego „ostatniego okrążenia”
 * (rejection sampling) i losujemy ponownie.
 *
 * @param {number} n liczba możliwych wyników
 * @param {(array: Uint32Array) => Uint32Array} randomSource źródło losowości;
 *   parametr istnieje po to, żeby test mógł podstawić przewidywalne wartości
 */
export function randomInt(n, randomSource = cryptoRandomSource) {
  if (!Number.isInteger(n) || n < 1 || n > UINT32_RANGE) {
    throw new RangeError('n musi być liczbą całkowitą od 1 do 2^32.');
  }

  const limit = Math.floor(UINT32_RANGE / n) * n;
  const buffer = new Uint32Array(1);

  while (true) {
    randomSource(buffer);
    const value = buffer[0];
    if (value < limit) {
      return value % n;
    }
  }
}

function uniqueChars(text, excludedChars) {
  return [...new Set(text)].filter((char) => !excludedChars.includes(char));
}

/**
 * Buduje listę wybranych zestawów znaków.
 * Każdy zestaw to tablica unikalnych znaków bez znaków wykluczonych.
 * Błędy mają polskie komunikaty, bo aplikacja pokazuje je użytkownikowi.
 */
export function buildCharsets(options) {
  const excludedChars = options.excludeSimilar ? SIMILAR_CHARS : '';
  const charsets = [];

  if (options.lowercase) charsets.push(uniqueChars(LOWERCASE, excludedChars));
  if (options.uppercase) charsets.push(uniqueChars(UPPERCASE, excludedChars));
  if (options.digits) charsets.push(uniqueChars(DIGITS, excludedChars));

  if (options.symbols) {
    const symbols = options.customSymbols ?? '';
    if (symbols.length === 0) {
      throw new Error('Podaj co najmniej jeden symbol albo odznacz symbole.');
    }
    if (!ALLOWED_SYMBOLS_PATTERN.test(symbols)) {
      throw new Error(`Własne symbole mogą zawierać tylko znaki ${DEFAULT_SYMBOLS} (najwyżej 20).`);
    }
    charsets.push(uniqueChars(symbols, excludedChars));
  }

  // Zabezpieczenie na wypadek zestawu, z którego wykluczono wszystkie znaki.
  return charsets.filter((charset) => charset.length > 0);
}

function validateLength(length) {
  if (!Number.isInteger(length) || length < MIN_LENGTH || length > MAX_LENGTH) {
    throw new RangeError(`Długość hasła musi wynosić od ${MIN_LENGTH} do ${MAX_LENGTH} znaków.`);
  }
}

/**
 * Generuje hasło zawierające co najmniej jeden znak z każdego wybranego zestawu.
 *
 * Każdy znak losujemy niezależnie z całej puli. Jeśli w haśle brakuje któregoś
 * zestawu, odrzucamy całe hasło. Dzięki temu każde poprawne hasło jest równie
 * prawdopodobne. Wstawianie wymaganych znaków na stałe pozycje
 * zmniejszyłoby tę losowość.
 */
export function generatePassword(options) {
  validateLength(options.length);

  const charsets = buildCharsets(options);
  if (charsets.length === 0) {
    throw new Error('Wybierz co najmniej jeden rodzaj znaków.');
  }

  const pool = charsets.flat();

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const chars = [];
    for (let i = 0; i < options.length; i++) {
      chars.push(pool[randomInt(pool.length)]);
    }

    const hasEveryCharset = charsets.every((charset) =>
      charset.some((char) => chars.includes(char)),
    );
    if (hasEveryCharset) {
      return chars.join('');
    }
  }

  throw new Error('Nie udało się wygenerować hasła. Zmień ustawienia i spróbuj ponownie.');
}

/**
 * Liczy entropię w bitach, czyli log2 liczby haseł, które generator może zwrócić.
 *
 * Hasło musi zawierać znak z każdego zestawu, więc nie wystarczy wzór
 * długość * log2(pula). Liczbę dozwolonych haseł liczymy metodą włączeń
 * i wyłączeń: od wszystkich haseł odejmujemy te bez zestawu A, bez zestawu B
 * itd., dodajemy z powrotem hasła bez A i B naraz (odjęte dwa razy) i tak dalej.
 *
 * Zestawów jest najwyżej 4, więc podzbiorów jest najwyżej 16. Liczby są duże
 * (do około 79^64), ale mieszczą się w typie Number. Ich zaokrąglenie
 * nie wpływa w zauważalny sposób na wynik logarytmu.
 */
export function calculateEntropy(length, charsets) {
  const sizes = charsets.map((charset) => charset.length);
  const poolSize = sizes.reduce((sum, size) => sum + size, 0);
  const subsetCount = 2 ** sizes.length;

  let count = 0;
  // Każda liczba od 0 do 2^k - 1 opisuje jeden podzbiór: bit i oznacza zestaw i.
  for (let mask = 0; mask < subsetCount; mask++) {
    let excludedSize = 0;
    let subsetSize = 0;
    for (let i = 0; i < sizes.length; i++) {
      if (mask & (1 << i)) {
        excludedSize += sizes[i];
        subsetSize++;
      }
    }
    const sign = subsetSize % 2 === 0 ? 1 : -1;
    count += sign * (poolSize - excludedSize) ** length;
  }

  return count > 0 ? Math.log2(count) : 0;
}
