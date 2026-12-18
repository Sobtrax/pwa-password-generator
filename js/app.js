// Obsługa interfejsu: odczyt formularza, generowanie, kopiowanie i komunikaty.
// Cała logika losowania jest w generator.js, a tutaj tylko łączymy ją z DOM.

import { buildCharsets, calculateEntropy, generatePassword } from './generator.js';
import { loadSettings, saveSettings } from './settings.js';
import { registerServiceWorker } from './pwa.js';

const form = document.getElementById('settings');
const passwordOutput = document.getElementById('password');
const formError = document.getElementById('form-error');
const copyButton = document.getElementById('copy-button');
const copyStatus = document.getElementById('copy-status');
const strengthMeter = document.getElementById('strength-meter');
const strengthText = document.getElementById('strength-text');
const updateBanner = document.getElementById('update-banner');
const updateButton = document.getElementById('update-button');

const fields = {
  length: document.getElementById('length'),
  lengthValue: document.getElementById('length-value'),
  lowercase: document.getElementById('lowercase'),
  uppercase: document.getElementById('uppercase'),
  digits: document.getElementById('digits'),
  symbols: document.getElementById('symbols'),
  customSymbols: document.getElementById('custom-symbols'),
  excludeSimilar: document.getElementById('exclude-similar'),
};

// Słowny szacunek entropii hasła.
function rateStrength(bits) {
  if (bits < 50) return 'Słabe';
  if (bits < 75) return 'Średnie';
  if (bits < 100) return 'Silne';
  return 'Bardzo silne';
}

// Polska odmiana: 1 bit, 2–4 bity (ale 12–14 bitów), 5+ bitów.
function bitsLabel(count) {
  if (count === 1) return 'bit';
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return 'bity';
  }
  return 'bitów';
}

function readOptions() {
  return {
    length: Number(fields.length.value),
    lowercase: fields.lowercase.checked,
    uppercase: fields.uppercase.checked,
    digits: fields.digits.checked,
    symbols: fields.symbols.checked,
    customSymbols: fields.customSymbols.value,
    excludeSimilar: fields.excludeSimilar.checked,
  };
}

function applySettings(settings) {
  fields.length.value = String(settings.length);
  fields.lowercase.checked = settings.lowercase;
  fields.uppercase.checked = settings.uppercase;
  fields.digits.checked = settings.digits;
  fields.symbols.checked = settings.symbols;
  fields.customSymbols.value = settings.customSymbols;
  fields.excludeSimilar.checked = settings.excludeSimilar;
}

// Stan pól zależnych od innych pól, odświeżany po każdej zmianie.
function updateDependentFields() {
  fields.lengthValue.textContent = fields.length.value;
  // Wyłączone pole nie jest też sprawdzane przez walidację HTML.
  fields.customSymbols.disabled = !fields.symbols.checked;
}

function showPassword(password, entropy) {
  passwordOutput.textContent = password;
  copyButton.disabled = false;
  formError.textContent = '';

  const roundedBits = Math.round(entropy);
  strengthMeter.value = entropy;
  strengthText.textContent = `${rateStrength(entropy)}, około ${roundedBits} ${bitsLabel(roundedBits)}`;
}

function showError(message) {
  // Stare hasło nie pasuje już do ustawień, więc je usuwamy.
  passwordOutput.textContent = '';
  copyButton.disabled = true;
  formError.textContent = message;
  strengthMeter.value = 0;
  strengthText.textContent = '';
}

function markCustomSymbolsValidity(isValid) {
  if (isValid) {
    fields.customSymbols.removeAttribute('aria-invalid');
  } else {
    fields.customSymbols.setAttribute('aria-invalid', 'true');
  }
}

function regenerate() {
  copyStatus.textContent = '';
  const options = readOptions();

  try {
    // Ta sama walidacja działa w generatorze, więc nie polegamy tylko na HTML.
    const password = generatePassword(options);
    const entropy = calculateEntropy(options.length, buildCharsets(options));
    markCustomSymbolsValidity(true);
    showPassword(password, entropy);
    saveSettings(options);
  } catch (error) {
    markCustomSymbolsValidity(!options.symbols || fields.customSymbols.checkValidity());
    showError(error.message);
  }
}

function selectPassword() {
  const range = document.createRange();
  range.selectNodeContents(passwordOutput);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

async function copyPassword() {
  const password = passwordOutput.textContent;
  if (!password) return;

  try {
    // navigator.clipboard istnieje tylko w bezpiecznym kontekście (HTTPS, localhost).
    await navigator.clipboard.writeText(password);
    copyStatus.textContent = 'Skopiowano';
  } catch {
    selectPassword();
    copyStatus.textContent = 'Nie udało się skopiować automatycznie. Hasło jest zaznaczone, skopiuj je ręcznie.';
  }
}

form.addEventListener('submit', (event) => {
  // Formularz służy tylko do ustawień, nic nie może trafić do sieci.
  event.preventDefault();
  regenerate();
});

form.addEventListener('input', () => {
  updateDependentFields();
  regenerate();
});

copyButton.addEventListener('click', copyPassword);

registerServiceWorker({
  onUpdateReady(applyUpdate) {
    updateBanner.hidden = false;
    updateButton.addEventListener('click', applyUpdate, { once: true });
  },
});

applySettings(loadSettings());
updateDependentFields();
regenerate();
