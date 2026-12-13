// Event-scoped profile editor (#/event/:id/profile/:profileId, or /new).
// The picker is constrained by the event: catalog only if defaults are on,
// host topics always, free text only if allowed. LCD mode can copy an existing
// profile into the event (order = preference ranking).

import { el } from '../el.js';
import { header, section, button, notice, flashNotice, topicPicker, lockedScreen } from '../components.js';
import { normalizeTopic } from '../normalize.js';
import { isLcd } from '../rules.js';

function draftAddTopic(ctx, draft, topic) {
  const descriptor = ctx.profiles.inferTopic(topic);
  if (!descriptor) return;
  const normalized = normalizeTopic(descriptor.label);
  if (draft.topics.some((t) => normalizeTopic(t.label) === normalized)) return;
  draft.topics.push(descriptor);
}

function backTarget(ctx, event) {
  return `#/event/${event.id}`;
}

export function eventProfile(ctx, params) {
  const event = ctx.events.get(params.id);
  if (!event) {
    return lockedScreen(ctx, 'This event is not on this device. Scan the event setup QR to join it.');
  }

  const isNew = params.profileId === 'new';
  const parts = [flashNotice(ctx)];

  if (isNew) {
    const draftKey = `event-new-${event.id}`;
    if (!ctx.state.draftProfile || ctx.state.draftFor !== draftKey) {
      ctx.state.draftFor = draftKey;
      ctx.state.draftProfile = {
        name: `${event.name || 'Event'} — my topics`,
        topics: [],
        eventId: event.id,
      };
    }
    const draft = ctx.state.draftProfile;

    const nameInput = el('input', { class: 'text-input', type: 'text', value: draft.name, 'aria-label': 'Profile name' });
    nameInput.addEventListener('input', () => { draft.name = nameInput.value; });

    const kids = [
      el('label', { class: 'field' }, [el('span', { class: 'field-label' }, 'Profile name'), nameInput]),
      topicPicker(ctx, {
        event,
        topics: draft.topics,
        onAdd: (topic) => { draftAddTopic(ctx, draft, topic); ctx.render(); },
        onRemove: (index) => { draft.topics.splice(index, 1); ctx.render(); },
        onMove: (index, delta) => {
          const target = index + delta;
          if (target < 0 || target >= draft.topics.length) return;
          const [moved] = draft.topics.splice(index, 1);
          draft.topics.splice(target, 0, moved);
          ctx.render();
        },
        onReorder: (from, to) => {
          const [moved] = draft.topics.splice(from, 1);
          draft.topics.splice(to, 0, moved);
          ctx.render();
        },
      }),
    ];

    // LCD: copy an existing profile into the event.
    if (isLcd(event)) {
      const existing = ctx.profiles.list();
      if (existing.length) {
        const select = el('select', { class: 'text-input', 'aria-label': 'Profile to copy' },
          existing.map((p) => el('option', { value: p.id }, p.name || 'Untitled profile')));
        kids.push(section('Copy an existing profile', [
          el('p', { class: 'muted' }, 'LCD events match with one profile. Copy a profile\u2019s topics (and their order) into this event profile.'),
          el('div', { class: 'name-row' }, [
            select,
            button('Copy topics', {
              onClick: () => {
                const source = ctx.profiles.get(select.value);
                if (!source) return;
                draft.topics = (source.topics || []).map((t) => ({ ...t }));
                ctx.render();
              },
            }),
          ]),
        ]));
      }
    }

    kids.push(el('div', { class: 'form-actions' }, [
      button('Save profile', {
        kind: 'primary',
        onClick: () => {
          if (draft.topics.length === 0) {
            ctx.flash('Add at least one topic before saving.', 'error');
            ctx.render();
            return;
          }
          const profile = ctx.profiles.create({ name: draft.name, topics: draft.topics, eventId: event.id });
          if (!event.setupProfileId) ctx.events.update(event.id, { setupProfileId: profile.id });
          ctx.state.draftFor = null;
          ctx.flash('Profile saved.', 'success');
          ctx.navigate(`/event/${event.id}`);
        },
      }),
      button('Cancel', { onClick: () => { ctx.state.draftFor = null; ctx.navigate(`/event/${event.id}`); } }),
    ]));

    return el('main', { class: 'screen' }, [
      header(ctx),
      section(`New profile for ${event.name || 'event'}`, kids),
    ]);
  }

  const profile = ctx.profiles.get(params.profileId);
  if (!profile) {
    return el('main', { class: 'screen' }, [
      header(ctx),
      section(null, [notice('Profile not found.', 'error'), button('Back to event', { onClick: () => ctx.navigate(`/event/${event.id}`) })]),
    ]);
  }

  const nameInput = el('input', { class: 'text-input', type: 'text', value: profile.name || '', 'aria-label': 'Profile name' });
  nameInput.addEventListener('input', () => { ctx.profiles.update(profile.id, { name: nameInput.value }); });

  return el('main', { class: 'screen' }, [
    header(ctx),
    section(`Edit profile — ${event.name || 'event'}`, [
      el('label', { class: 'field' }, [
        el('span', { class: 'field-label' }, 'Profile name'),
        nameInput,
      ]),
      topicPicker(ctx, {
        event,
        topics: profile.topics,
        onAdd: (topic) => { ctx.profiles.addTopic(profile.id, topic); ctx.render(); },
        onRemove: (index) => { ctx.profiles.removeTopic(profile.id, index); ctx.render(); },
        onMove: (index, delta) => { ctx.profiles.moveTopic(profile.id, index, delta); ctx.render(); },
        onReorder: (from, to) => { ctx.profiles.moveTopic(profile.id, from, to - from); ctx.render(); },
      }),
      el('div', { class: 'form-actions' }, [
        button('Done', { kind: 'primary', onClick: () => ctx.navigate('/') }),
      ]),
      el('p', { class: 'muted' }, 'Topics and name apply immediately.'),
    ]),
  ]);
}