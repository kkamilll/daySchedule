// Runs before first paint so the page never flashes in the wrong theme
(() => {
  let saved = null;
  try { saved = localStorage.getItem('dp_theme_v2'); } catch {}
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = saved === 'dark' || saved === 'light' ? saved : system;
})();
