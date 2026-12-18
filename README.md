# Generator bezpiecznych haseł (PWA)

Aplikacja generuje losowe hasła bezpośrednio w przeglądarce. Działa offline i można ją zainstalować na telefonie oraz komputerze. Hasło powstaje na urządzeniu użytkownika. Aplikacja go nie wysyła ani nie zapisuje.

## Funkcje

- długość hasła od 8 do 64 znaków (domyślnie 20)
- wybór rodzajów znaków: małe litery, wielkie litery, cyfry, symbole (domyślnie wszystkie)
- własny zestaw symboli (spośród `!@#$%^&*_+=?.:;~-`)
- pomijanie podobnych znaków `I l 1 O 0 o`
- szacowana entropia w bitach i słowna ocena siły
- kopiowanie do schowka
- zapamiętywanie ustawień (bez hasła)

## Technologie

HTML5, CSS i JavaScript (moduły ES), bez frameworka, bez zależności i bez kroku budowania. Losowanie korzysta z Web Crypto API. Działanie offline zapewniają Service Worker, Cache API i Web App Manifest. Testy korzystają z wbudowanego w Node.js `node --test`.

## Struktura plików

```text
index.html               strona (jeden ekran)
manifest.webmanifest     manifest aplikacji (nazwa, ikony, tryb wyświetlania)
sw.js                    service worker; leży w katalogu głównym, żeby obejmował całą aplikację
package.json             "type": "module" i skrypt "test"
css/style.css            style, motyw jasny i ciemny
js/app.js                formularz, zdarzenia, DOM
js/generator.js          czysta logika losowania i entropii, bez DOM
js/settings.js           odczyt, walidacja i zapis ustawień
js/pwa.js                rejestracja i aktualizacja service workera
icons/                   ikony 192, 512 i maskable 512 (kłódka)
tests/                   testy automatyczne
```

Wszystkie ścieżki są względne (`./...`), więc aplikacja działa także w podkatalogu, np. `https://user.github.io/repo/`.

## Uruchomienie

Service worker działa tylko przez HTTPS albo na `localhost`. Projekt trzeba więc uruchomić przez serwer, a nie otwierać pliku przez `file://`:

```bash
python3 -m http.server 8000
```

Następnie otwórz `http://localhost:8000/`.

## Testy

### Automatyczne

Wymagany jest Node.js w wersji 20 lub nowszej. Nie trzeba instalować żadnych pakietów:

```bash
npm test
```

Jeśli domyślny `node` jest starszy, przełącz wersję, np. `nvm use 20`.

Testy sprawdzają między innymi:
- długość hasła 8, 20 i 64 znaki
- obecność każdego wybranego zestawu i brak znaków spoza puli
- pomijanie podobnych znaków i liczenie powtórzonych symboli tylko raz
- błędy przy braku zestawów i niepoprawnej długości
- `randomInt`: zakres wyników i odrzucanie wartości od `limit`, z podstawionym źródłem losowym
- entropię na małym przykładzie policzonym ręcznie
- wartości domyślne przy uszkodzonych ustawieniach i przy niedostępnym `localStorage`
- to, że zapis ustawień nie przenosi dodatkowych pól (np. hasła)

### Ręczne

- Chrome lub Edge, Firefox oraz telefon z Androidem lub iOS
- DevTools → Application: manifest bez błędów, service worker aktywny
- tryb offline (DevTools → Network → Offline), potem odświeżenie i generowanie hasła
- brak hasła w Local Storage, Cache Storage, żądaniach sieciowych i konsoli
- aktualizacja: podnieś wersję w `sw.js` (`password-generator-v1` → `v2`), odśwież stronę, kliknij „Odśwież” na pasku „Dostępna nowa wersja”
- obsługa samą klawiaturą (Tab, Spacja, strzałki, Enter) i widok przy szerokości 320 px

## Wdrożenie (GitHub Pages)

1. Umieść pliki projektu w repozytorium na GitHubie (katalog główny gałęzi `main`).
2. W repozytorium wybierz Settings → Pages, a w Source wskaż „Deploy from a branch”, gałąź `main` i katalog `/ (root)`.
3. Po chwili aplikacja będzie dostępna pod adresem `https://<użytkownik>.github.io/<repozytorium>/`. GitHub Pages zapewnia HTTPS, którego wymaga service worker.

Katalogi `tests/`, plik `package.json` i ten README nie są potrzebne do działania strony, ale nie przeszkadzają.

**Przy każdej zmianie plików aplikacji podnieś wersję cache w `sw.js`** (`CACHE_NAME`). Bez tego zainstalowane kopie aplikacji dalej będą korzystać ze starych plików.

## Jak działa service worker

- **install**: pobiera wszystkie pliki aplikacji i zapisuje je w cache o nazwie z wersją, np. `password-generator-v1`. Pliki są pobierane z pominięciem pamięci HTTP przeglądarki (`cache: 'reload'`), żeby nowa wersja nie zapisała starych plików.
- **activate**: usuwa stare wersje cache, ale tylko te z prefiksem `password-generator-`. Na GitHub Pages wszystkie projekty jednego użytkownika mają wspólną domenę, więc nie wolno usuwać cudzych cache.
- **fetch**: obsługuje tylko żądania GET z tej samej domeny, strategią „cache first”: najpierw cache, a sieć tylko awaryjnie. Szuka wyłącznie we własnym cache. Gdy nie ma sieci, nawigacja w obrębie aplikacji dostaje zapisany `index.html`.
- **aktualizacja**: gdy przeglądarka wykryje zmieniony `sw.js`, nowy worker instaluje się i czeka. Strona pokazuje wtedy „Dostępna nowa wersja” i przycisk „Odśwież”. Kliknięcie wysyła workerowi wiadomość `SKIP_WAITING`, worker wywołuje `skipWaiting()`, a po zdarzeniu `controllerchange` strona przeładowuje się jeden raz. Przy pierwszej instalacji strona nie jest przeładowywana.

## Sposób losowania

1. Jedynym źródłem losowości jest `crypto.getRandomValues()`, czyli kryptograficzny generator przeglądarki. `Math.random()` nie jest używany, bo nie nadaje się do celów bezpieczeństwa.
2. Liczbę z przedziału `0…n−1` otrzymujemy przez **rejection sampling**. Losujemy 32-bitową liczbę, liczymy `limit = Math.floor(2^32 / n) * n` i odrzucamy wartości `>= limit`. Dopiero potem bierzemy `wartość % n`. Samo `wartość % n` faworyzowałoby małe wyniki, bo 2^32 zwykle nie dzieli się przez `n`.
3. Każdy znak hasła losujemy niezależnie z całej puli (połączonych wybranych zestawów).
4. Jeśli w haśle brakuje znaku z któregoś wybranego zestawu, odrzucamy **całe** hasło i losujemy od nowa. Dzięki temu każde poprawne hasło jest równie prawdopodobne. Wymagane znaki nie trafiają na stałe pozycje. Po 10 000 nieudanych próbach generator zgłasza błąd zamiast zwrócić hasło niespełniające warunków.

## Entropia i ocena siły

Entropia to `log2` liczby haseł, które generator może zwrócić przy danych ustawieniach. Hasło musi zawierać znak z każdego wybranego zestawu, więc liczbę dozwolonych haseł liczymy metodą włączeń i wyłączeń:

```text
liczba = suma po podzbiorach S wybranych zestawów:
         (-1)^|S| * (rozmiar puli - suma rozmiarów zestawów w S)^długość
```

Przykład: zestawy `{a, b}` i `{1}`, długość 2. Wynik to `3² − 1² − 2² + 0² = 4` (hasła `a1`, `1a`, `b1`, `1b`), czyli 2 bity.

| Entropia | Ocena |
|---|---|
| poniżej 50 bitów | słabe |
| od 50 do poniżej 75 | średnie |
| od 75 do poniżej 100 | silne |
| od 100 | bardzo silne |

**Progi są umowne**, a ocena jest tylko szacunkiem. Zakłada, że atakujący zna ustawienia generatora i zgaduje hasło losowo. Nie uwzględnia tego, jak hasło jest przechowywane w serwisie ani wycieków.

## Bezpieczeństwo i prywatność

- Hasło nie jest zapisywane w `localStorage`, IndexedDB, Cache API, adresie URL ani w logach. W `localStorage`, pod jednym kluczem, trafiają tylko ustawienia: długość, wybrane zestawy, własne symbole i pomijanie podobnych znaków.
- Hasło nie jest wysyłane przez sieć. Formularz nie ma atrybutu `action`, a zdarzenie `submit` jest przechwytywane przez `preventDefault()`.
- Hasło trafia do strony przez `textContent`, nigdy przez `innerHTML`.
- Polityka CSP (`default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`) blokuje zewnętrzne zasoby, skrypty i style inline oraz wysyłanie formularzy. Aplikacja nie używa zewnętrznych skryptów, fontów, CDN ani analityki.

## Ograniczenia

- **Aplikacja nie czyści schowka.** Przeglądarka nie gwarantuje takiej operacji. Skopiowane hasło zostaje w schowku (a w niektórych systemach w historii schowka), dopóki użytkownik go nie nadpisze.
- Gdy schowek jest niedostępny (np. stara przeglądarka albo brak zgody), aplikacja zaznacza hasło i prosi o ręczne skopiowanie.
- Gdy `localStorage` jest niedostępny (np. zablokowane dane witryn), aplikacja działa, ale nie pamięta ustawień.
- JavaScript nie pozwala bezpiecznie wymazać hasła z pamięci. Hasło znika ze strony po wygenerowaniu nowego albo po zamknięciu karty.
- Rozszerzenia przeglądarki z dostępem do strony mogą odczytać hasło. To ograniczenie każdej aplikacji webowej.
- Instalacja zależy od przeglądarki. Chrome i Edge pokazują przycisk instalacji. Na iOS trzeba wybrać „Udostępnij → Do ekranu początkowego”. Firefox na komputerze może nie oferować instalacji (zależy od wersji i systemu), ale strona działa w nim normalnie, także offline.
- Ocena siły jest szacunkiem opartym na umownych progach (patrz wyżej).
