// Home: how-to (dismissible), pending-compare banner, event selector + event
// setup QR, profile list (extras highlighted when active), and the present
// (match) QR built from the selected profiles. Profiles are edited in their own
// view (Edit button) — never inline here.

import { el } from '../el.js';
import {
  header, section, button, notice, flashNotice, qrPanel, profileCard,
  statusBadge, formatTime,
} from '../components.js';
import { QR_COLORS, MODES } from '../constants.js';
import { eventWindowStatus, profileValidity, isLcd } from '../rules.js';
import { buildEventPayload, buildMatchPayload } from '../payload.js';

function howToSection(ctx) {
  if (ctx.storage.getSession('howto.dismissed')) return null;
  return section('How Overlap works', [
    el('ol', { class: 'howto-list' }, [
      el('li', {}, 'Join an event by scanning its setup QR — or create one and share it.'),
      el('li', {}, 'Pick the profile(s) you want to present. Topics travel as salted hashes, never as plain text.'),
      el('li', {}, 'Show your match QR and scan each other\u2019s codes.'),
      el('li', {}, 'See your common interests. Zero matches? That is a conversation starter.'),
    ]),
    el('p', { class: 'muted' }, 'Match codes can only be read by people who scanned the event setup QR — the event salt never travels inside a match code.'),
    button('Got it', { small: true, onClick: () => { ctx.storage.setSession('howto.dismissed', true); ctx.render(); } }),
  ], { className: 'howto' });
}

function pendingBanner(ctx, now) {
  const pending = ctx.storage.getSession('pending');
  if (!pending || pending.k !== 'match') return null;
  const event = ctx.events.get(pending.e);
  if (!event || eventWindowStatus(event, now) === 'ended') return null;
  return el('div', { class: 'banner' }, [
    el('span', { class: 'banner-text' },
      pending.n ? `Someone shared their interests — ${pending.n} is waiting to compare.` : 'Someone shared their interests — compare now.'),
    el('span', { class: 'banner-actions' }, [
      button('Compare now', { small: true, kind: 'primary', onClick: () => ctx.navigate(`/event/${pending.e}`) }),
      button('Dismiss', { small: true, onClick: () => { ctx.storage.removeSession('pending'); ctx.render(); } }),
    ]),
  ]);
}

function pasteLinkCard(ctx) {
  const input = el('input', { class: 'text-input', type: 'text', placeholder: 'Paste a shared Overlap link…', 'aria-label': 'Paste a shared link' });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      ctx.ingestLink(input.value);
    }
  });
  return section('No camera? Paste a link', [
    el('div', { class: 'name-row' }, [
      input,
      button('Compare', { onClick: () => ctx.ingestLink(input.value) }),
    ]),
    el('p', { class: 'muted' }, 'Event, match and transfer links are all handled exactly like scanning their QR.'),
  ]);
}

function eventSelector(ctx, eventsList, selected) {
  if (eventsList.length === 0) {
    return section('Events', [
      notice('No events on this device yet. Create one, or scan an event setup QR to join.', 'info'),
      button('Create event', { kind: 'primary', onClick: () => ctx.navigate('/event/new') }),
    ]);
  }
  const kids = [];
  if (eventsList.length > 1) {
    kids.push(el('p', { class: 'muted' }, 'Active events — pick one:'));
    kids.push(el('div', { class: 'event-list' }, eventsList.map((event) => {
      const active = selected && event.id === selected.id;
      return el('button', {
        type: 'button',
        class: `event-option${active ? ' event-option-active' : ''}`,
        onClick: () => { ctx.state.selectedEventId = event.id; ctx.state.selectedProfileIds = null; ctx.render(); },
      }, [
        el('span', { class: 'event-option-name' }, event.name || 'Untitled event'),
        el('span', { class: 'event-option-meta' }, [
          el('span', { class: 'badge' }, event.mode === MODES.LCD ? 'LCD' : 'Normal'),
          statusBadge(event, ctx.now()),
        ]),
      ]);
    })));
  }
  if (selected) {
    kids.push(el('div', { class: 'event-selected' }, [
      el('div', { class: 'event-selected-head' }, [
        el('h3', { class: 'event-selected-name' }, selected.name || 'Untitled event'),
        el('span', { class: 'event-selected-meta' }, [
          el('span', { class: 'badge' }, selected.mode === MODES.LCD ? 'Least common denominator' : 'Normal'),
          statusBadge(selected, ctx.now()),
        ]),
      ]),
      el('p', { class: 'muted event-times' }, [
        el('span', {}, `Starts: ${formatTime(selected.startsAt)}`),
        el('span', {}, ` · Ends: ${formatTime(selected.endsAt)}`),
      ]),
    ]));
  }
  kids.push(el('div', { class: 'event-actions' }, [
    button('Create event', { onClick: () => ctx.navigate('/event/new') }),
    selected ? button('Event details & compare', { onClick: () => ctx.navigate(`/event/${selected.id}`) }) : null,
  ]));
  return section('Events', kids);
}

function profilesCard(ctx, event) {
  const profiles = ctx.profiles.list();
  const def = ctx.profiles.ensureDefault();
  // Profiles linked to a different event are simply not listed here — they
  // belong to that event (they can still be managed from the event screen or
  // the standalone profile editor).
  const visible = profiles.filter((p) => !event || !p.eventId || p.eventId === event.id);
  const others = visible.filter((p) => p.id !== def.id);
  const selectedIds = ctx.state.selectedProfileIds;

  const kids = [];
  if (!event) {
    kids.push(notice('Select or create an event to build a match QR.', 'info'));
  }

  const renderProfile = (profile, { isDefault }) => {
    const validity = event ? profileValidity(profile, event) : { valid: true };
    const active = !!selectedIds && selectedIds.includes(profile.id);
    // Event-linked profiles edit in the event-scoped editor (shows the event's
    // custom/host fields); standalone profiles edit in the standalone editor.
    const editHref = profile.eventId
      ? `#/event/${profile.eventId}/profile/${profile.id}`
      : `#/profile/${profile.id}`;
    return profileCard(ctx, {
      profile,
      event,
      active,
      onToggle: event && validity.valid ? () => toggleProfile(ctx, event, profile.id) : null,
      onDelete: isDefault ? null : () => { ctx.profiles.delete(profile.id); ctx.state.selectedProfileIds = null; ctx.render(); },
      editHref,
    });
  };

  kids.push(renderProfile(def, { isDefault: true }));
  for (const profile of others) kids.push(renderProfile(profile, { isDefault: false }));
  kids.push(button('Create profile', { onClick: () => ctx.navigate('/profile/new') }));
  if (event) {
    kids.push(el('p', { class: 'muted' },
      isLcd(event)
        ? 'LCD events use a single profile — topic order is your preference ranking.'
        : 'Normal events stack profiles additively — tap a profile to highlight it and add its topics to your QR.'));
  }
  return section('Your profiles', kids);
}

function toggleProfile(ctx, event, profileId) {
  const ids = new Set(ctx.state.selectedProfileIds || []);
  if (ids.has(profileId)) {
    ids.delete(profileId);
  } else {
    if (isLcd(event)) ids.clear(); // LCD: one profile only
    ids.add(profileId);
  }
  ctx.state.selectedProfileIds = [...ids];
  ctx.render();
}

async function presentQrCard(ctx, event) {
  if (!event) return null;
  const status = eventWindowStatus(event, ctx.now());
  const selectedIds = ctx.state.selectedProfileIds;
  const profiles = (selectedIds || [])
    .map((id) => ctx.profiles.get(id))
    .filter(Boolean);
  // Send only the topics this event allows. Disallowed topics are simply not
  // sent — the profile card warns that they will not be sent.
  const topics = [];
  for (const p of profiles) {
    const v = profileValidity(p, event);
    if (v.valid) topics.push(...(v.allowed || []));
  }

  const kids = [];
  if (status === 'not-started') {
    kids.push(notice(`This event hasn\u2019t started yet (starts ${formatTime(event.startsAt)}). Codes will say \u201cnot started\u201d until then.`, 'warn'));
  }
  if (topics.length === 0) {
    kids.push(notice('Select at least one profile with topics to build your match QR.', 'warn'));
    return section('Your match QR', kids);
  }

  const hashes = await ctx.hasher.hashTopics(topics, event.salt);
  const name = event.showNames ? event.myName || undefined : undefined;
  const payload = buildMatchPayload({ eventId: event.id, hashes, name });
  const url = ctx.shareUrl(payload);
  // Yellow when a name rides in the payload, green otherwise.
  const color = payload.n ? QR_COLORS.matchWithName : QR_COLORS.match;
  const svg = ctx.qr.renderOrNull(url, color);
  kids.push(qrPanel({
    svg,
    url,
    color,
    note: payload.n
      ? `Yellow match QR: your name (${payload.n}) is being sent along with your hashed topics — names are plaintext by design, because names are meant to be seen. The topics stay hashed, no salt is included, and only people who scanned this event\u2019s setup QR can read it.`
      : 'Green match QR: hashed topics only — no name, no salt, no plain text. Only people who scanned this event\u2019s setup QR can read it.',
  }));
  if (event.showNames && !event.myName) {
    kids.push(notice('Names are collected at this event, but you haven\u2019t saved one — your QR will not include a name.', 'warn'));
  }
  return section('Your match QR', kids);
}

export async function home(ctx) {
  const now = ctx.now();
  const eventsList = ctx.events.list();
  let selected = eventsList.find((e) => e.id === ctx.state.selectedEventId) || null;
  if (!selected && eventsList.length > 0) {
    selected = eventsList[0];
    ctx.state.selectedEventId = selected.id;
  }
  if (selected && ctx.state.selectedProfileIds == null) {
    const def = ctx.profiles.ensureDefault();
    ctx.state.selectedProfileIds = profileValidity(def, selected).valid ? [def.id] : [];
  }

  return el('main', { class: 'screen' }, [
    header(ctx),
    flashNotice(ctx),
    howToSection(ctx),
    pendingBanner(ctx, now),
    eventSelector(ctx, eventsList, selected),
    await presentQrCard(ctx, selected),
    profilesCard(ctx, selected),
    pasteLinkCard(ctx),
  ]);
}