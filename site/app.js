// Three small things: the copy buttons, saying so when this page is out of date, and counting the visit.
for (const note of document.querySelectorAll('.stale[data-updated]')) note.hidden = Date.now() - Date.parse(note.dataset.updated) < 6 * 3600e3;
for (const button of document.querySelectorAll('[data-copy], [data-copy-from]')) {
  const label = button.textContent, from = document.getElementById(button.dataset.copyFrom);
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(from?.textContent ?? button.dataset.copy); button.textContent = from ? 'Copied. Now paste it.' : 'Copied'; } catch {
      from?.closest('details').setAttribute('open', '');
      getSelection().selectAllChildren(from ?? button.previousElementSibling);
      button.textContent = 'Selected';
    }
    setTimeout(() => { button.textContent = label; }, from ? 4000 : 1600);
  });
}

// Says that the page was opened, and which site linked here: never the full address, and nothing about you.
// visits/worker.mjs is what hears it. Nothing on the page waits for it.
try {
  if (!navigator.webdriver) {
    const from = document.referrer ? new URL(document.referrer).hostname : '', asked = new URLSearchParams(location.search);
    navigator.sendBeacon('/seen', JSON.stringify({ page: location.pathname, from, ref: asked.get('ref') ?? asked.get('utm_source') ?? '' }));
  }
} catch { /* the page is worth more than the count */ }
