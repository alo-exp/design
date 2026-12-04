// Ālo Labs house behaviour: theme toggle, header menu, docs page list and copy buttons.
// Generic: no project strings and no network access. Load with `defer`, after assets/theme-init.js.
(() => {
  const root = document.documentElement;

  // Theme. theme-init.js has already set data-theme before first paint; the key is shared with it.
  const THEME_KEY = root.dataset.themeKey || 'alo-theme';
  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    const current = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');
    const label = () => themeToggle.setAttribute('aria-label', `Switch to ${current() === 'dark' ? 'light' : 'dark'} theme`);
    themeToggle.addEventListener('click', () => {
      const next = current() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch (error) { /* storage unavailable */ }
      label();
    });
    label();
  }

  // Header menu: full screen below 1281px, opened by #menu-toggle.
  const menuToggle = document.getElementById('menu-toggle');
  const nav = document.getElementById(menuToggle?.getAttribute('aria-controls') || 'site-nav');
  if (menuToggle && nav) {
    const wide = matchMedia('(min-width: 1281px)');
    const isOpen = () => nav.classList.contains('open');
    const setMenu = (open) => {
      nav.classList.toggle('open', open);
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.style.overflow = open ? 'hidden' : '';
    };
    menuToggle.addEventListener('click', () => setMenu(!isOpen()));
    nav.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) { setMenu(false); menuToggle.focus(); }
    });
    wide.addEventListener('change', () => { if (wide.matches && isOpen()) setMenu(false); });
  }

  // Docs: the page list folds behind #doc-menu-toggle below 900px (without JavaScript it stays open).
  const side = document.getElementById('doc-side');
  const docMenu = document.getElementById('doc-menu-toggle');
  if (side && docMenu) {
    docMenu.addEventListener('click', () => {
      const open = !side.classList.contains('open');
      side.classList.toggle('open', open);
      docMenu.setAttribute('aria-expanded', String(open));
    });
  }

  // Copy buttons: data-copy holds the text.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button || !navigator.clipboard) return;
    const idle = (button.dataset.idle ??= button.textContent);
    navigator.clipboard.writeText(button.dataset.copy).then(() => {
      button.textContent = 'Copied';
      button.classList.add('done');
      setTimeout(() => { button.textContent = idle; button.classList.remove('done'); }, 1600);
    }, () => { /* permission denied: leave the button as it is */ });
  });
})();
