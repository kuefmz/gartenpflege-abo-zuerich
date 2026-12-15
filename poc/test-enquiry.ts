const canonicalOrigin = 'https://gartenpflege-abo-zuerich.ch';
const endpoint = 'https://script.google.com/macros/s/AKfycbzvns-kxu-wuKob1HVXQL09rSIK_XXa5_-Z8reYHVCw08JibuBLFJRJ6SA8uX8NNo3c/exec';
const button = document.querySelector<HTMLButtonElement>('#poc-submit');
const status = document.querySelector<HTMLElement>('#poc-status');

if (button && status && location.origin === canonicalOrigin) {
  button.disabled = false;
  status.textContent = 'Bereit für einen Test mit fest vorgegebenen Beispieldaten.';
  let sending = false;
  button.addEventListener('click', async () => {
    if (sending) return;
    sending = true;
    button.disabled = true;
    status.textContent = 'Test wird gesendet …';
    try {
      const response = await fetch(endpoint, {
        method: 'POST', credentials: 'omit', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'application/json' },
        body: 'gartenpflege-poc-synthetic-v1',
        signal: AbortSignal.timeout(15000)
      });
      const result = await response.json();
      if (!response.ok || result?.ok !== true || result.mode !== 'poc' ||
        !/^GP-[0-9]{8}-[A-F0-9]{16}$/.test(result.reference)) {
        status.textContent = 'Die Speicherung des Tests wurde nicht bestätigt.';
        return;
      }
      status.textContent = (result.duplicate === true ? 'Dieser Test wurde bereits gespeichert. Referenz: ' :
        'Test gespeichert. Referenz: ') + result.reference;
      document.dispatchEvent(new CustomEvent('garden:analytics', { detail: 'poc_test_submit' }));
    } catch {
      status.textContent = 'Der Test konnte nicht bestätigt werden. Versuchen Sie es später erneut.';
    } finally {
      sending = false;
      button.disabled = false;
    }
  });
}

export {};
