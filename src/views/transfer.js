// Transfer (#/transfer). Outgoing: red QR + URL, plaintext by design, with a
// loud "Are you sure this is not for matches?" confirmation. Incoming: the
// scanned transfer payload waits as pending; import REPLACES all profiles and
// settings after explicit confirmation. Oversized payloads fall back to
// link-only.

import { el } from '../el.js';
import { header, section, button, notice, flashNotice, qrPanel } from '../components.js';
import { QR_COLORS } from '../constants.js';
import { buildTransferPayload } from '../payload.js';

function incomingTransfer(ctx, payload) {
  return el('main', { class: 'screen' }, [
    header(ctx),
    flashNotice(ctx),
    section('Transfer code scanned', [
      notice('PLAINTEXT WARNING: a transfer code contains every profile and setting from another device, unhashed. This is the loud contrast with green match QRs — never treat a transfer QR as a match QR.', 'error'),
      el('p', {}, `It contains ${payload.profiles.length} profile${payload.profiles.length === 1 ? '' : 's'} and a settings object.`),
      el('p', {}, 'Importing will REPLACE all profiles and settings on this device.'),
      el('p', {}, 'Are you sure this is not for matches?'),
      el('div', { class: 'form-actions' }, [
        button('Import & replace my data', {
          kind: 'danger',
          onClick: () => {
            ctx.transfer.importData(payload);
            ctx.theme.apply();
            ctx.storage.removeSession('pending');
            ctx.state.selectedEventId = null;
            ctx.state.compare = null;
            ctx.state.selectedProfileIds = null;
            ctx.flash('Transfer complete — profiles and settings were replaced.', 'success');
            ctx.navigate('/');
          },
        }),
        button('Cancel', {
          onClick: () => { ctx.storage.removeSession('pending'); ctx.navigate('/'); },
        }),
      ]),
    ]),
  ]);
}

function outgoingTransfer(ctx) {
  if (!ctx.state.transferRevealed) {
    return el('main', { class: 'screen' }, [
      header(ctx),
      flashNotice(ctx),
      section('Show transfer QR', [
        notice('The transfer QR is PLAINTEXT by design — it carries every profile and setting on this device, unhashed.', 'warn'),
        el('p', {}, 'Match QRs are green and hashed; transfer QRs are red and plaintext.'),
        el('p', {}, 'Are you sure this is not for matches?'),
        el('div', { class: 'form-actions' }, [
          button('I\u2019m sure — show the transfer QR', {
            kind: 'danger',
            onClick: () => { ctx.state.transferRevealed = true; ctx.render(); },
          }),
          button('Cancel', { onClick: () => ctx.navigate('/settings') }),
        ]),
      ]),
    ]);
  }

  const data = ctx.transfer.exportData();
  const url = ctx.shareUrl(buildTransferPayload(data));
  const svg = ctx.qr.renderOrNull(url, QR_COLORS.transfer);
  return el('main', { class: 'screen' }, [
    header(ctx),
    flashNotice(ctx),
    section('Transfer QR', [
      notice('PLAINTEXT — profiles + settings. Share only with your own devices (airdrop, messaging…). Import replaces all data on the target device after confirmation.', 'error'),
      qrPanel({
        svg,
        url,
        color: QR_COLORS.transfer,
        note: 'If the payload is too large for a QR, share the link instead.',
      }),
      button('Hide', { onClick: () => { ctx.state.transferRevealed = false; ctx.render(); } }),
    ]),
  ]);
}

export function transfer(ctx) {
  const pending = ctx.storage.getSession('pending');
  if (pending && pending.k === 'transfer') return incomingTransfer(ctx, pending);
  return outgoingTransfer(ctx);
}