// Event creation (#/event/new). Events cannot be edited after creation —
// delete the event and create a new one instead.
// Host topics are added via a custom-only row (emoji + text + Add); the
// built-in catalog is NOT offered here.
//
// Window: native datetime-local pickers (display follows the device locale;
// values are stored as ISO 8601 yyyy-mm-ddThh:mm). Required — defaults are
// today midnight → today 23:59. There is no "open / no times" option.

import { el } from '../el.js';
import {
  header, section, button, notice, flashNotice, toggle, radioGroup, chip, localDateTimeString,
} from '../components.js';
import { MODES } from '../constants.js';

function todayBounds(now) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = new Date(now); end.setHours(23, 59, 0, 0);
  return { startsAt: localDateTimeString(start), endsAt: localDateTimeString(end) };
}

function getDraft(ctx) {
  if (!ctx.state.eventDraft || ctx.state.eventDraftFor !== 'new') {
    ctx.state.eventDraftFor = 'new';
    const { startsAt, endsAt } = todayBounds(ctx.now());
    ctx.state.eventDraft = {
      name: '',
      mode: MODES.MATCH,
      startsAt,
      endsAt,
      useDefaults: true,
      customTopics: [],
      freeText: true,
      showNames: false,
    };
  }
  return ctx.state.eventDraft;
}

function isValidDateTime(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  return !Number.isNaN(new Date(value).getTime());
}

function endsBeforeStarts(startsAt, endsAt) {
  if (!isValidDateTime(startsAt) || !isValidDateTime(endsAt)) return false;
  return new Date(endsAt).getTime() <= new Date(startsAt).getTime();
}

export function eventNew(ctx) {
  const draft = getDraft(ctx);
  const rerender = () => ctx.render();

  const nameInput = el('input', { class: 'text-input', type: 'text', value: draft.name, placeholder: 'Event name', 'aria-label': 'Event name' });
  nameInput.addEventListener('input', () => { draft.name = nameInput.value; });

  // Date messages (required error + end≤start warning) update in place. The
  // pickers are NEVER rebuilt while editing — a full re-render here used to
  // destroy the datetime input mid-session, which "locked" it after one change.
  const dateMsgBox = el('div', { class: 'date-msgs' });
  const refreshDateMessages = () => {
    const kids = [];
    if (ctx.state.dateError) kids.push(notice(ctx.state.dateError, 'error'));
    if (endsBeforeStarts(draft.startsAt, draft.endsAt)) {
      kids.push(notice('The end time is not after the start time — the event would be ended immediately.', 'warn'));
    }
    dateMsgBox.replaceChildren(...kids);
  };

  const syncDate = (input, field) => {
    draft[field] = input.value;
    ctx.state.dateError = null;
    refreshDateMessages();
  };
  const bindDateTime = (input, field) => {
    // 'input' keeps it live; 'change' guarantees the commit is captured. Both
    // are idempotent and neither triggers a re-render.
    input.addEventListener('input', () => syncDate(input, field));
    input.addEventListener('change', () => syncDate(input, field));
  };

  const startsInput = el('input', { class: 'text-input', type: 'datetime-local', value: draft.startsAt, 'aria-label': 'Starts at' });
  const endsInput = el('input', { class: 'text-input', type: 'datetime-local', value: draft.endsAt, 'aria-label': 'Ends at' });
  bindDateTime(startsInput, 'startsAt');
  bindDateTime(endsInput, 'endsAt');

  const emojiInput = el('input', { class: 'emoji-input', type: 'text', placeholder: 'emoji', 'aria-label': 'Topic emoji', maxlength: 8 });
  const topicInput = el('input', { class: 'text-input', type: 'text', placeholder: 'New event topic…', 'aria-label': 'New event topic' });
  const addTopic = () => {
    const label = topicInput.value.trim();
    if (!label) return;
    draft.customTopics.push({ label, icon: emojiInput.value.trim() });
    rerender();
  };
  topicInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addTopic(); } });

  const save = () => {
    if (!draft.name.trim()) {
      ctx.flash('Event name is required.', 'error');
      rerender();
      return;
    }
    if (!isValidDateTime(draft.startsAt)) {
      ctx.state.dateError = 'The start time is required.';
      refreshDateMessages();
      return;
    }
    if (!isValidDateTime(draft.endsAt)) {
      ctx.state.dateError = 'The end time is required.';
      refreshDateMessages();
      return;
    }
    const created = ctx.events.create(draft);
    ctx.state.eventDraftFor = null;
    ctx.state.dateError = null;
    ctx.flash(`Event "${created.name}" created — share its setup QR to let people join.`, 'success');
    ctx.navigate(`/event/${created.id}`);
  };

  const parts = [];
  parts.push(flashNotice(ctx));

  parts.push(section('Event details', [
    el('label', { class: 'field' }, [
      el('span', { class: 'field-label' }, 'Name'),
      nameInput,
    ]),
    el('div', { class: 'field' }, [
      el('span', { class: 'field-label' }, 'Type'),
      radioGroup('mode', [
        { value: MODES.MATCH, label: 'Normal', description: 'Shows common interests. No match is fine — it is a conversation starter.' },
        { value: MODES.LCD, label: 'Least common denominator', description: 'Preference ranking. Results always aim to provide common ground.' },
      ], draft.mode, (value) => { draft.mode = value; rerender(); }),
    ]),
    el('div', { class: 'field' }, [
      el('span', { class: 'field-label' }, 'Window (required)'),
      el('div', { class: 'time-row' }, [
        el('label', { class: 'date-field' }, [el('span', { class: 'date-label' }, 'Starts'), startsInput]),
        el('label', { class: 'date-field' }, [el('span', { class: 'date-label' }, 'Ends'), endsInput]),
      ]),
      dateMsgBox,
      el('p', { class: 'muted' }, 'The pickers display your device\u2019s locale format; values are stored as ISO 8601 (yyyy-mm-ddThh:mm). Defaults: today midnight → today 23:59.'),
      el('p', { class: 'muted' }, 'Events cannot be edited after creation — delete the event and create a new one instead.'),
    ]),
  ]));

  const topicKids = [
    toggle('Default topics', draft.useDefaults, (checked) => { draft.useDefaults = checked; rerender(); },
      'Default topics (built-in catalog) are available to participants.'),
    el('div', { class: 'field' }, [
      el('span', { class: 'field-label' }, 'Event topics (host-defined)'),
      draft.customTopics.length
        ? el('span', { class: 'chip-list' }, draft.customTopics.map((t, index) =>
            chip(t.label, { icon: t.icon, onRemove: () => { draft.customTopics.splice(index, 1); rerender(); } })))
        : el('p', { class: 'muted' }, 'No event topics yet.'),
      el('div', { class: 'freetext-controls custom-only-row' }, [emojiInput, topicInput, button('Add', { small: true, onClick: addTopic })]),
      el('p', { class: 'muted' }, 'Custom-only row — the built-in catalog is not offered here.'),
    ]),
    toggle('Free text', draft.freeText, (checked) => { draft.freeText = checked; rerender(); },
      'Participants may add their own topics.'),
    (!draft.useDefaults && draft.customTopics.length === 0)
      ? notice('Defaults are off and there are no event topics — participants would have nothing to pick. Add at least one event topic or enable defaults.', 'warn')
      : null,
    el('p', { class: 'muted' },
      draft.useDefaults
        ? 'With defaults on, participants can reuse their default profiles.'
        : 'With defaults off, the event is topic-specific: joining creates an unselected profile the participant must populate from the event\u2019s topics.'),
  ];
  parts.push(section('Topics', topicKids));

  parts.push(section('Options', [
    toggle('Collect names', draft.showNames, (checked) => { draft.showNames = checked; rerender(); },
      'Names appear in QR codes. Social events usually leave this off; corporate contexts need them.'),
  ]));

  parts.push(el('div', { class: 'form-actions' }, [
    button('Create event', { kind: 'primary', onClick: save }),
    button('Cancel', { onClick: () => { ctx.state.eventDraftFor = null; ctx.state.dateError = null; ctx.navigate('/'); } }),
  ]));

  refreshDateMessages(); // seed the in-place date messages for the initial state
  return el('main', { class: 'screen' }, [header(ctx), ...parts]);
}