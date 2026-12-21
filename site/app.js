// Two small things: the copy buttons, and saying so when this page is out of date.
for (const note of document.querySelectorAll('.stale[data-updated]')) note.hidden = Date.now() - Date.parse(note.dataset.updated) < 6 * 3600e3;
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(button.dataset.copy); button.textContent = 'Copied'; } catch {
      getSelection().selectAllChildren(button.previousElementSibling);
      button.textContent = 'Selected';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
}
