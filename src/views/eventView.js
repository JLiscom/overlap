// Event view (#/event/:id). Host info + names + setup QR + event profiles, and
// the scanner compare flow when an incoming match payload is pending:
// incoming → presented (green QR + Continue) → results (match or LCD), with
// "Show my QR again" and "Reset" on the results screen.

import { el } from '../el.js';
import {
  header, section, button, notice, flashNotice, qrPanel, profileCard, chip,
  statusBadge, formatTime, lockedScreen,
} from '../components.js';
import { iconForTopic } from '../catalog.js';
import { QR_COLORS, MODES } from '../constants.js';
import { eventWindowStatus, profileValidity, isLcd } from '../rules.js';
import { buildEventPayload, buildMatchPayload } from '../payload.js';

function defaultSelection(ctx, event) {
  const def = ctx.profiles.ensureDefault();
  return profileValidity(def, event).valid ? [def.id] : [];
}

function resetHomeSelections(ctx) {
  ctx.state.selectedProfileIds = null; // home re-initialises to default-only
}

function resetMatch(ctx) {
  ctx.storage.removeSession('pending');
  ctx.state.compare = null;
  resetHomeSelections(ctx);
  ctx.navigate('/');
}

function toggleCompareSelection(compare, event, profileId) {
  const ids = new Set(compare.selectedProfileIds);
  if (ids.has(profileId)) {
    ids.delete(profileId);
  } else {
    if (isLcd(event)) ids.clear(); // LCD: one profile only
    ids.add(profileId);
  }
  compare.selectedProfileIds = [...ids];
}

async function doMatch(ctx, event, compare) {
  const profiles = compare.selectedProfileIds
    .map((id) => ctx.profiles.get(id))
    .filter(Boolean);
  // Send only the topics this event allows; disallowed ones are dropped with a
  // warning on the profile card.
  const topics = [];
  for (const p of profiles) {
    const v = profileValidity(p, event);
    if (v.valid) topics.push(...(v.allowed || []));
  }
  if (topics.length === 0) {
    ctx.flash('Pick at least one profile with topics.', 'warn');
    ctx.render();
    return;
  }
  const hashes = await ctx.hasher.hashTopics(topics, event.salt);
  const name = event.showNames ? event.myName || undefined : undefined;
  const matchPayload = buildMatchPayload({ eventId: event.id, hashes, name });
  const url = ctx.shareUrl(matchPayload);
  // Yellow when a name rides in the payload, green otherwise.
  const color = matchPayload.n ? QR_COLORS.matchWithName : QR_COLORS.match;
  const svg = ctx.qr.renderOrNull(url, color);
  const result = await ctx.match.compare({
    myTopics: topics,
    theirHashes: compare.payload.t,
    salt: event.salt,
    mode: event.mode,
  });
  ctx.state.compare = { ...compare, stage: 'presented', svg, url, result, topics, matchPayload };
  resetHomeSelections(ctx); // non-default profiles reset after every match
  ctx.render();
}

function incomingCard(ctx, event, compare) {
  const payload = compare.payload;
  const validProfiles = ctx.profiles.list().filter((p) => profileValidity(p, event).valid);
  return section(payload.n ? `Matches with ${payload.n}` : 'Incoming match', [
    el('p', {}, payload.n
      ? `${payload.n} shared ${payload.t.length} hashed topics with you.`
      : `Someone shared ${payload.t.length} hashed topics with you.`),
    el('p', { class: 'muted' }, isLcd(event)
      ? 'LCD mode: pick one profile — topic order is your preference ranking.'
      : 'Pick the profile(s) to match with. Normal events stack profiles additively.'),
    el('div', { class: 'profile-select-list' }, validProfiles.length
      ? validProfiles.map((p) => profileCard(ctx, {
          profile: p,
          event,
          active: compare.selectedProfileIds.includes(p.id),
          onToggle: () => { toggleCompareSelection(compare, event, p.id); ctx.render(); },
          editHref: p.eventId ? `#/event/${event.id}/profile/${p.id}` : `#/profile/${p.id}`,
        }))
      : [notice('You have no valid profile for this event yet — go back and create one.', 'warn')]),
    event.showNames && !event.myName
      ? notice('Names are collected at this event, but you haven\u2019t saved one — your QR will not include a name.', 'warn')
      : null,
    button('Match', {
      kind: 'primary',
      disabled: compare.selectedProfileIds.length === 0,
      onClick: () => { doMatch(ctx, event, compare); },
    }),
  ]);
}

function presentedCard(ctx, event, compare) {
  const payload = compare.payload;
  const myName = compare.matchPayload && compare.matchPayload.n;
  const kids = [
    el('p', {}, 'Show this QR to them — they scan it with their camera and see the same matches. Or continue to see yours right away.'),
    qrPanel({
      svg: compare.svg,
      url: compare.url,
      color: myName ? QR_COLORS.matchWithName : QR_COLORS.match,
      note: myName
        ? `Yellow match QR: your name (${myName}) is being sent along with your hashed topics — names are plaintext by design, because names are meant to be seen. The topics themselves stay hashed, no salt is included, and only readers holding the event salt can compare.`
        : 'Green match QR: hashed topics only — no name, no salt, no plain text. Only readers holding the event salt can compare.',
    }),
  ];
  kids.push(button('Continue', { kind: 'primary', onClick: () => { compare.stage = 'results'; ctx.render(); } }));
  return section(payload.n ? `Matches with ${payload.n}` : 'Your match QR', kids);
}

async function resultsCard(ctx, event, compare) {
  const result = compare.result;
  const kids = [];
  if (event.mode === MODES.LCD) {
    kids.push(el('p', { class: 'muted' },
      `Ranked by adding both positions together, least to greatest — rank 1 is the highest priority, so the smallest total (both of you ranking it highly) comes first. Showing the top ${result.shared.length} of ${result.totalShared} shared.`));
    if (result.shared.length === 0) {
      kids.push(notice('No shared topics to rank — nothing common ground can be computed.', 'warn'));
    }
    if (result.shared.length) {
      kids.push(el('ol', { class: 'lcd-list' }, result.shared.map((t, i) => el('li', { class: 'lcd-row' }, [
        el('span', { class: 'topic-rank' }, String(i + 1)),
        el('span', { class: 'topic-icon', 'aria-hidden': 'true' }, iconForTopic(t)),
        el('span', { class: 'topic-label' }, t.label),
      ]))));
    }
  } else if (result.shared.length > 0) {
    kids.push(el('p', {}, `You share ${result.shared.length} interest${result.shared.length === 1 ? '' : 's'} — out of your ${result.myTotal} and their ${result.theirTotal}.`));
    kids.push(el('span', { class: 'chip-list result-chips' }, result.shared.map((t) =>
      chip(t.label, { icon: iconForTopic(t), sensitive: t.sensitive }))));
  } else {
    kids.push(el('p', { class: 'zero-state' }, 'No interests in common — that is a conversation starter!'));
    kids.push(el('p', { class: 'muted' },
      `They listed ${result.theirTotal} topics; you listed ${result.myTotal}. Zero common interests is a feature, not an error.`));
  }
  kids.push(el('p', { class: 'muted' }, 'Both of you see the same matches. If they did not scan your QR, offer to show it again.'));
  kids.push(el('div', { class: 'form-actions' }, [
    button('Show my QR again', { onClick: () => { compare.stage = 'presented'; ctx.render(); } }),
    button('Reset', { kind: 'danger', onClick: () => resetMatch(ctx) }),
  ]));
  return section(compare.payload.n ? `Matches with ${compare.payload.n}` : 'Your matches', kids);
}

function nameCard(ctx, event) {
  if (!event.showNames) {
    return el('p', { class: 'muted' }, 'Names are not collected at this event — match QRs never carry names here.');
  }
  const draftValue = ctx.state.nameDraft != null ? ctx.state.nameDraft : (event.myName || '');
  const nameInput = el('input', { class: 'text-input', type: 'text', value: draftValue, placeholder: 'Your name', 'aria-label': 'Your name' });
  nameInput.addEventListener('input', () => { ctx.state.nameDraft = nameInput.value; });
  return section(event.myName ? 'Your name' : 'Add your name (collected at this event)', [
    event.myName ? null : notice('Names appear in match QRs. Corporate contexts need them; you can also skip and generate QRs without a name.', 'info'),
    el('div', { class: 'name-row' }, [
      nameInput,
      button('Save name', {
        onClick: () => {
          const value = (ctx.state.nameDraft != null ? ctx.state.nameDraft : nameInput.value).trim();
          ctx.events.setMyName(event.id, value);
          ctx.state.nameDraft = null;
          ctx.flash('Name saved — new QRs will include it.', 'success');
          ctx.render();
        },
      }),
    ]),
    el('p', { class: 'muted' }, 'Name changes apply to newly generated QR codes.'),
  ]);
}

function deleteEvent(ctx, event) {
  ctx.events.remove(event.id); // also purges profiles linked to the event
  if (ctx.state.selectedEventId === event.id) ctx.state.selectedEventId = null;
  if (ctx.state.compare && ctx.state.compare.payload?.e === event.id) ctx.state.compare = null;
  const pending = ctx.storage.getSession('pending');
  if (pending && pending.e === event.id) ctx.storage.removeSession('pending');
  ctx.state.confirmDeleteEventId = null;
  ctx.flash(`Event "${event.name || 'Untitled'}" deleted.`, 'success');
  ctx.navigate('/');
}

function deleteSection(ctx, event) {
  return section('Delete event', [
    el('p', { class: 'muted' }, 'Deleting removes the event, its secret salt, and any profiles linked to it from this device. There is no undo. Events cannot be edited — to change an event, delete it and create a new one.'),
    ctx.state.confirmDeleteEventId === event.id
      ? el('div', { class: 'btn-row' }, [
          button('Yes, delete this event', { kind: 'danger', onClick: () => deleteEvent(ctx, event) }),
          button('Cancel', { onClick: () => { ctx.state.confirmDeleteEventId = null; ctx.render(); } }),
        ])
      : button('Delete event', { kind: 'danger', onClick: () => { ctx.state.confirmDeleteEventId = event.id; ctx.render(); } }),
  ]);
}

export async function eventView(ctx, params) {
  const event = ctx.events.get(params.id);
  if (!event) {
    return lockedScreen(ctx, 'This event is not on this device. Scan the event setup QR to join it.');
  }
  const now = ctx.now();
  const status = eventWindowStatus(event, now);
  if (status === 'ended') {
    return lockedScreen(ctx, 'This event has ended. Its data and salt were purged from this device.');
  }

  // Pick up the pending incoming match payload (scanner flow). The pending
  // payload is authoritative: once it is gone (dismissed/reset/for another
  // event), any in-memory compare state is dropped.
  const pending = ctx.storage.getSession('pending');
  if (pending && pending.k === 'match' && pending.e === event.id) {
    if (!ctx.state.compare) {
      ctx.state.compare = {
        stage: 'incoming',
        payload: pending,
        selectedProfileIds: defaultSelection(ctx, event),
        result: null,
        svg: null,
        url: null,
        topics: null,
        matchPayload: null,
      };
    }
  } else if (ctx.state.compare) {
    ctx.state.compare = null;
  }
  const compare = ctx.state.compare;
  const compareActive = compare && status === 'open';

  const parts = [flashNotice(ctx)];

  parts.push(section(event.name || 'Event', [
    el('div', { class: 'badge-row' }, [
      el('span', { class: 'badge' }, event.mode === MODES.LCD ? 'Least common denominator' : 'Normal'),
      statusBadge(event, now),
    ]),
    el('p', { class: 'muted' }, [
      el('span', {}, `Starts: ${formatTime(event.startsAt)}`),
      el('span', {}, ` · Ends: ${formatTime(event.endsAt)}`),
    ]),
  ]));

  if (status === 'not-started') {
    parts.push(notice(`This event hasn\u2019t started yet (starts ${formatTime(event.startsAt)}). Codes will say \u201cnot started\u201d until then — comparisons are paused.`, 'warn'));
  }

  if (event.showNames) parts.push(nameCard(ctx, event));

  if (compareActive) {
    if (compare.stage === 'incoming') parts.push(incomingCard(ctx, event, compare));
    else if (compare.stage === 'presented') parts.push(presentedCard(ctx, event, compare));
    else if (compare.stage === 'results') parts.push(await resultsCard(ctx, event, compare));
    parts.push(el('div', { class: 'form-actions' }, [
      button('Back to home', { onClick: () => ctx.navigate('/') }),
    ]));
    return el('main', { class: 'screen' }, [header(ctx), ...parts]);
  }

  // Setup QR — the ticket carrying the event salt. Black normally; yellow when
  // a name is being sent (the event collects names and one is saved), so the
  // color signals that match QRs from this event will include the person's name.
  const setupPayload = buildEventPayload(event);
  const setupUrl = ctx.shareUrl(setupPayload);
  const namesBeingSent = event.showNames && !!event.myName;
  const setupColor = namesBeingSent ? QR_COLORS.matchWithName : QR_COLORS.event;
  const setupSvg = ctx.qr.renderOrNull(setupUrl, setupColor);
  parts.push(section('Event setup QR', [
    qrPanel({
      svg: setupSvg,
      url: setupUrl,
      color: setupColor,
      note: namesBeingSent
        ? `Yellow setup QR: this event collects names and your name (${event.myName}) is being sent — match QRs from this event will include it (plaintext, by design). This code itself carries the event's secret salt; share it only with people at the event. Match codes are unreadable without it.`
        : 'Black setup QR: share with people at the event — this code carries the event\u2019s secret salt. Match codes are unreadable without it. No name is being sent at this event.',
    }),
  ]));

  // Profiles for this event: only the option to create/populate a profile for
  // this specific event. Existing profiles are managed on the home page (where
  // event-linked profiles edit in the event-scoped editor with the custom fields).
  const profileKids = [];
  if (!event.useDefaults) {
    let setup = event.setupProfileId ? ctx.profiles.get(event.setupProfileId) : null;
    if (!setup) {
      setup = ctx.profiles.create({ name: `${event.name || 'Event'} — my topics`, eventId: event.id, topics: [] });
      ctx.events.update(event.id, { setupProfileId: setup.id });
    }
    profileKids.push(notice('This event is topic-specific: populate your profile from the event\u2019s topics.', 'info'));
    profileKids.push(profileCard(ctx, {
      profile: setup,
      event,
      editHref: `#/event/${event.id}/profile/${setup.id}`,
    }));
  }
  profileKids.push(button('Create a profile for this event', {
    onClick: () => ctx.navigate(`/event/${event.id}/profile/new`),
  }));
  if (isLcd(event)) {
    profileKids.push(el('p', { class: 'muted' }, 'LCD events match with a single profile — when creating one you can copy an existing profile (order = preference ranking).'));
  }
  parts.push(section('Profiles for this event', profileKids));

  parts.push(deleteSection(ctx, event));

  parts.push(el('div', { class: 'form-actions' }, [
    button('Back to home', { onClick: () => ctx.navigate('/') }),
  ]));

  return el('main', { class: 'screen' }, [header(ctx), ...parts]);
}