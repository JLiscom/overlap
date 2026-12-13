// Theme: auto (follows system prefers-color-scheme) / light / dark. Applied via
// data-theme on <html>. An inline <head> script in index.html sets it before
// paint (no flash); this controller re-applies on settings change and on system
// theme change (matchMedia listener). Missing setting = auto.

export function createThemeController({ settings, win, doc }) {
  const QUERY = '(prefers-color-scheme: dark)';
  const mq = typeof win.matchMedia === 'function' ? win.matchMedia(QUERY) : null;

  function systemPrefersDark() {
    return !!(mq && mq.matches);
  }

  function resolvedTheme() {
    const theme = settings.get().theme; // 'auto' | 'light' | 'dark'
    if (theme === 'light') return 'light';
    if (theme === 'dark') return 'dark';
    return systemPrefersDark() ? 'dark' : 'light';
  }

  function apply() {
    const theme = resolvedTheme();
    doc.documentElement.setAttribute('data-theme', theme);
    return theme;
  }

  // Returns an unsubscribe function.
  function watch(onChange) {
    if (!mq) return () => {};
    const handler = () => {
      apply();
      if (typeof onChange === 'function') onChange();
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(handler);
      return () => mq.removeListener(handler);
    }
    return () => {};
  }

  return { apply, resolvedTheme, systemPrefersDark, watch };
}