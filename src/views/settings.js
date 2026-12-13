// Settings (#/settings): appearance (auto/light/dark, applied immediately),
// transfer entry point, privacy notes, data counts and a two-step
// "Clear all data". The LCD display count is a fixed constant, not a setting.

import { el } from '../el.js';
import { header, section, button, notice, flashNotice } from '../components.js';
import { STORAGE_NAMESPACE } from '../constants.js';

function themeButton(ctx, value, label, current) {
  return button(label, {
    kind: current === value ? 'primary' : 'secondary',
    onClick: () => {
      ctx.settings.update({ theme: value });
      ctx.theme.apply(); // apply immediately
      ctx.render();
    },
  });
}

export function settings(ctx) {
  const current = ctx.settings.get();
  const profiles = ctx.profiles.list();
  const eventsList = ctx.events.list();

  const parts = [flashNotice(ctx)];

  parts.push(section('Appearance', [
    el('p', { class: 'muted' }, 'Auto follows your system theme (prefers-color-scheme).'),
    el('div', { class: 'btn-row' }, [
      themeButton(ctx, 'auto', 'Auto (system)', current.theme),
      themeButton(ctx, 'light', 'Light', current.theme),
      themeButton(ctx, 'dark', 'Dark', current.theme),
    ]),
  ]));

  parts.push(section('Transfer', [
    notice('The transfer QR is PLAINTEXT (profiles + settings) and red. It is for moving your data between your own devices — never a match code.', 'warn'),
    button('Show transfer QR', { onClick: () => ctx.navigate('/transfer') }),
  ]));

  parts.push(section('Privacy', [
    el('ul', { class: 'privacy-list' }, [
      el('li', {}, 'Each event gets a unique random 128-bit salt at creation.'),
      el('li', {}, 'The salt travels only inside the event setup QR — match QRs never contain it.'),
      el('li', {}, 'Match codes carry only truncated SHA-256 hashes of your topics, salted with the event salt.'),
      el('li', {}, 'Raw topics never leave your device inside a match or event code.'),
      el('li', {}, 'Expired event data and salts are purged from the device automatically.'),
      el('li', {}, `Everything is stored locally (${STORAGE_NAMESPACE}.* in this browser). No backend, no accounts, no analytics, no network calls at runtime.`),
      el('li', {}, 'Honest limit: hashes + attendance-gated salt protect against casual reading, not against a determined offline attacker who possesses both the QR and a device copy.'),
    ]),
  ]));

  const dataKids = [
    el('p', {}, `${profiles.length} profile${profiles.length === 1 ? '' : 's'} · ${eventsList.length} event${eventsList.length === 1 ? '' : 's'} stored.`),
  ];
  if (ctx.state.confirmClear) {
    dataKids.push(notice('This wipes every profile, event, salt and setting on this device. There is no undo.', 'error'));
    dataKids.push(el('div', { class: 'btn-row' }, [
      button('Yes, clear everything', {
        kind: 'danger',
        onClick: () => {
          ctx.storage.clear();
          ctx.state.selectedEventId = null;
          ctx.state.compare = null;
          ctx.state.selectedProfileIds = null;
          ctx.state.draftProfile = null;
          ctx.state.draftFor = null;
          ctx.state.eventDraft = null;
          ctx.state.eventDraftFor = null;
          ctx.state.confirmClear = false;
          ctx.state.transferRevealed = false;
          ctx.flash('All data cleared.', 'success');
          ctx.navigate('/');
        },
      }),
      button('Cancel', { onClick: () => { ctx.state.confirmClear = false; ctx.render(); } }),
    ]));
  } else {
    dataKids.push(button('Clear all data', { kind: 'danger', onClick: () => { ctx.state.confirmClear = true; ctx.render(); } }));
  }
  parts.push(section('Data', dataKids));

  return el('main', { class: 'screen' }, [header(ctx), ...parts]);
}