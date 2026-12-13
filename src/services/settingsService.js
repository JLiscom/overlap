// Settings: { theme } with validated defaults. Settings default to
// { theme: 'auto' }; a missing or invalid value falls back to auto.
// (The LCD display count is a fixed constant — LCD_SHOW_COUNT — not a setting.)

import { SETTINGS_DEFAULTS, THEME_OPTIONS } from '../constants.js';

export function createSettingsService({ storage }) {
  function get() {
    const stored = storage.get('settings', {});
    const source = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    return {
      theme: THEME_OPTIONS.includes(source.theme) ? source.theme : SETTINGS_DEFAULTS.theme,
    };
  }

  function update(patch = {}) {
    const next = get();
    if (patch.theme !== undefined && THEME_OPTIONS.includes(patch.theme)) next.theme = patch.theme;
    storage.set('settings', next);
    return next;
  }

  function reset() {
    storage.set('settings', { ...SETTINGS_DEFAULTS });
    return { ...SETTINGS_DEFAULTS };
  }

  return { get, update, reset };
}