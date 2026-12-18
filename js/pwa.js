// Rejestracja service workera i obsługa aktualizacji aplikacji.

/**
 * @param {{ onUpdateReady: (applyUpdate: () => void) => void }} callbacks
 *   onUpdateReady jest wywoływane, gdy nowa wersja czeka na aktywację.
 *   Wywołanie applyUpdate aktywuje ją i przeładowuje stronę.
 */
export function registerServiceWorker({ onUpdateReady }) {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  // Przeładowanie ma nastąpić tylko po kliknięciu „Odśwież”, a nie np. przy
  // pierwszej instalacji. Flaga chroni też przed pętlą przeładowań.
  let reloadRequested = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloadRequested) return;
    reloadRequested = false;
    window.location.reload();
  });

  function offerUpdate(worker) {
    onUpdateReady(() => {
      reloadRequested = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    });
  }

  // Ścieżka względna: aplikacja działa też w podkatalogu, np. na GitHub Pages.
  navigator.serviceWorker
    .register('./sw.js')
    .then((registration) => {
      // Brak kontrolera oznacza pierwszą instalację. Wtedy nie ma czego aktualizować.
      if (registration.waiting && navigator.serviceWorker.controller) {
        offerUpdate(registration.waiting);
      }

      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            offerUpdate(worker);
          }
        });
      });
    })
    .catch(() => {
      // Bez service workera aplikacja nadal działa, tylko nie offline.
      // Nie logujemy szczegółów, żeby konsola pozostała czysta.
    });
}
