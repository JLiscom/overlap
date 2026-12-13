// Standalone profile editor (#/profile/new and #/profile/:id). Profiles live
// independently of events; constraints are applied per event at match time.
// The full catalog + free text are available here.

import { el } from '../el.js';
import { header, section, button, notice, flashNotice, topicPicker } from '../components.js';
import { normalizeTopic } from '../normalize.js';

function draftAddTopic(ctx, draft, topic) {
  const descriptor = ctx.profiles.inferTopic(topic);
  if (!descriptor) return;
  const normalized = normalizeTopic(descriptor.label);
  if (draft.topics.some((t) => normalizeTopic(t.label) === normalized)) return;
  draft.topics.push(descriptor);
}

export function profileNew(ctx) {
  const draftKey = 'standalone-new';
  if (!ctx.state.draftProfile || ctx.state.draftFor !== draftKey) {
    ctx.state.draftFor = draftKey;
    ctx.state.draftProfile = { name: '', topics: [], eventId: null };
  }
  const draft = ctx.state.draftProfile;

  const nameInput = el('input', { class: 'text-input', type: 'text', value: draft.name, placeholder: 'Profile name (e.g. “New people”)', 'aria-label': 'Profile name' });
  nameInput.addEventListener('input', () => { draft.name = nameInput.value; });

  return el('main', { class: 'screen' }, [
    header(ctx),
    flashNotice(ctx),
    section('New profile', [
      el('label', { class: 'field' }, [el('span', { class: 'field-label' }, 'Name'), nameInput]),
      topicPicker(ctx, {
        event: null,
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
      el('div', { class: 'form-actions' }, [
        button('Create profile', {
          kind: 'primary',
          onClick: () => {
            if (draft.topics.length === 0) {
              ctx.flash('Add at least one topic before creating.', 'error');
              ctx.render();
              return;
            }
            ctx.profiles.create({ name: draft.name, topics: draft.topics, eventId: null });
            ctx.state.draftFor = null;
            ctx.flash('Profile created.', 'success');
            ctx.navigate('/');
          },
        }),
        button('Cancel', { onClick: () => { ctx.state.draftFor = null; ctx.navigate('/'); } }),
      ]),
      el('p', { class: 'muted' }, 'Order = preference ranking (used by LCD events). Profiles can be linked to an event or stay based on default topics.'),
    ]),
  ]);
}

export function profileEdit(ctx, params) {
  const profile = ctx.profiles.get(params.id);
  if (!profile) {
    return el('main', { class: 'screen' }, [
      header(ctx),
      section(null, [notice('Profile not found.', 'error'), button('Back to home', { onClick: () => ctx.navigate('/') })]),
    ]);
  }

  const nameInput = el('input', { class: 'text-input', type: 'text', value: profile.name || '', 'aria-label': 'Profile name' });
  nameInput.addEventListener('input', () => { ctx.profiles.update(profile.id, { name: nameInput.value }); });

  const kids = [
    el('label', { class: 'field' }, [el('span', { class: 'field-label' }, 'Name'), nameInput]),
    topicPicker(ctx, {
      event: null,
      topics: profile.topics,
      onAdd: (topic) => { ctx.profiles.addTopic(profile.id, topic); ctx.render(); },
      onRemove: (index) => { ctx.profiles.removeTopic(profile.id, index); ctx.render(); },
      onMove: (index, delta) => { ctx.profiles.moveTopic(profile.id, index, delta); ctx.render(); },
      onReorder: (from, to) => { ctx.profiles.moveTopic(profile.id, from, to - from); ctx.render(); },
    }),
    el('div', { class: 'form-actions' }, [
      profile.isDefault ? null : button('Delete profile', {
        kind: 'danger',
        onClick: () => { ctx.profiles.delete(profile.id); ctx.flash('Profile deleted.', 'success'); ctx.navigate('/'); },
      }),
      button('Done', { kind: 'primary', onClick: () => ctx.navigate('/') }),
    ]),
  ];
  if (profile.isDefault) {
    kids.push(el('p', { class: 'muted' }, 'The default profile is reusable at any event that allows default topics.'));
  }

  return el('main', { class: 'screen' }, [header(ctx), section('Edit profile', kids)]);
}