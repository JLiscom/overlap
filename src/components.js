// Shared UI components — one place for header, buttons, cards, chips, picker,
// selected list, QR panel, notices and time formatting. Views compose these;
// no innerHTML anywhere except the trusted QR SVG string in qrPanel.

import { el, svgEl } from './el.js';
import { CATALOG_GROUPS, iconForTopic, isSensitiveTopic } from './catalog.js';
import { QR_COLORS } from './constants.js';
import { eventWindowStatus, profileValidity } from './rules.js';

// ---------- logo ----------
export function logo(size = 30) {
  return svgEl('svg', {
    viewBox: '0 0 48 48', width: String(size), height: String(size),
    class: 'logo', 'aria-hidden': 'true', focusable: 'false',
  }, [
    svgEl('rect', { x: 0, y: 0, width: 48, height: 48, rx: 11, fill: '#4f46e5' }),
    svgEl('circle', { cx: 19, cy: 24, r: 11.5, fill: 'rgba(255,255,255,0.72)' }),
    svgEl('circle', { cx: 29, cy: 24, r: 11.5, fill: 'rgba(255,255,255,0.72)' }),
  ]);
}

export function header(ctx) {
  return el('header', { class: 'app-header' }, [
    el('a', { class: 'brand', href: '#/', onClick: (e) => { e.preventDefault(); ctx.navigate('/'); } }, [
      logo(),
      el('span', { class: 'brand-title' }, 'Overlap'),
    ]),
    el('nav', { class: 'header-nav' }, [
      el('a', { href: '#/' }, 'Home'),
      el('a', { href: '#/settings' }, 'Settings'),
    ]),
  ]);
}

// ---------- primitives ----------
export function button(label, { onClick, kind = 'secondary', disabled = false, small = false, type = 'button', ...rest } = {}) {
  return el('button', {
    type,
    class: `btn btn-${kind}${small ? ' btn-small' : ''}`,
    disabled: disabled || undefined,
    onClick: onClick || undefined,
    ...rest,
  }, label);
}

export function section(title, children, opts = {}) {
  return el('section', { class: `card${opts.className ? ' ' + opts.className : ''}` }, [
    title ? el('h2', { class: 'card-title' }, title) : null,
    ...children,
  ]);
}

export function notice(message, kind = 'info') {
  return el('div', { class: `notice notice-${kind}`, role: kind === 'error' ? 'alert' : 'status' }, message);
}

export function flashNotice(ctx) {
  if (!ctx.state.flash) return null;
  const { message, kind } = ctx.state.flash;
  ctx.state.flash = null;
  return notice(message, kind || 'info');
}

export function chip(label, { icon, onClick, onRemove, sensitive = false, active = false } = {}) {
  const kids = [
    icon ? el('span', { class: 'chip-icon', 'aria-hidden': 'true' }, icon) : null,
    el('span', { class: 'chip-label' }, label),
    sensitive ? el('span', { class: 'chip-warn', title: 'Sensitive topic' }, '⚠') : null,
    onRemove ? el('button', {
      type: 'button', class: 'chip-remove', 'aria-label': `Remove ${label}`,
      onClick: (e) => { e.stopPropagation(); onRemove(); },
    }, '×') : null,
  ];
  return el('button', {
    type: 'button',
    class: `chip${active ? ' chip-active' : ''}`,
    onClick: onClick || undefined,
  }, kids);
}

export function toggle(label, checked, onChange, description) {
  const input = el('input', { type: 'checkbox', checked: checked || undefined });
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'toggle-row' }, [
    el('span', { class: 'toggle-text' }, [
      el('span', { class: 'toggle-label' }, label),
      description ? el('span', { class: 'toggle-desc' }, description) : null,
    ]),
    el('span', { class: 'toggle-switch' }, input),
  ]);
}

export function radioGroup(name, options, value, onChange) {
  return el('div', { class: 'radio-group', role: 'radiogroup' }, options.map((opt) => {
    const input = el('input', { type: 'radio', name, value: opt.value, checked: opt.value === value || undefined });
    input.addEventListener('change', () => { if (input.checked) onChange(opt.value); });
    return el('label', { class: `radio-card${opt.value === value ? ' radio-active' : ''}` }, [
      input,
      el('span', { class: 'radio-text' }, [
        el('span', { class: 'radio-label' }, opt.label),
        opt.description ? el('span', { class: 'radio-desc' }, opt.description) : null,
      ]),
    ]);
  }));
}

// ---------- time ----------
// All times are ISO 8601 (datetime-local strings like 2026-12-12T18:30).
export function formatTime(value) {
  if (!value) return 'open';
  return String(value);
}

// Local datetime-local string (no timezone, no Z) — ISO 8601.
export function localDateTimeString(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function statusBadge(event, now) {
  const status = eventWindowStatus(event, now);
  const label = status === 'open' ? 'Open' : status === 'not-started' ? 'Not started' : 'Ended';
  return el('span', { class: `badge badge-${status}` }, label);
}

// ---------- QR panel ----------
export function copyButton(getUrl) {
  return button('Copy link', {
    small: true,
    onClick: async () => {
      const url = typeof getUrl === 'function' ? getUrl() : getUrl;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Fallback: select the visible link input so the user can copy manually.
        const input = document.querySelector('.qr-link input');
        if (input) { input.focus(); input.select(); }
      }
    },
  });
}

export function qrPanel({ svg, url, note, color }) {
  const holder = el('div', { class: `qr-holder qr-${(color || QR_COLORS.event).replace('#', '')}` });
  if (svg) {
    holder.innerHTML = svg; // trusted: self-generated QR SVG only
  } else {
    holder.append(el('div', { class: 'qr-too-big' }, 'This code is too large for a QR — share the link instead.'));
  }
  const linkInput = el('input', { class: 'qr-url', readonly: '', value: url, 'aria-label': 'Share link' });
  return el('div', { class: 'qr-panel' }, [
    holder,
    el('div', { class: 'qr-link' }, [linkInput, copyButton(url)]),
    note ? el('p', { class: 'qr-note' }, note) : null,
  ]);
}

// ---------- topics ----------
export function sensitiveNote() {
  return notice('Share with care: this profile includes a sensitive topic (⚠). It is only revealed when both people share it.', 'warn');
}

// Pointer-Events drag reordering — works for mouse AND touch (the HTML5 DnD
// API does not work on touchscreens). The ▲/▼ buttons remain as the accessible
// fallback. Commit happens on pointerup via onReorder(fromIndex, toIndex);
// rows are reordered live in the DOM for feedback, then the view re-renders
// from state.
function attachDrag(listEl, onReorder) {
  let dragEl = null;
  let fromIndex = -1;

  listEl.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.drag-handle');
    if (!handle) return;
    const row = handle.closest('.topic-row');
    if (!row) return;
    e.preventDefault();
    dragEl = row;
    fromIndex = Number(row.dataset.index);
    row.classList.add('dragging');
    listEl.classList.add('drag-active');
    try {
      handle.setPointerCapture(e.pointerId);
    } catch { /* capture unsupported — drag still works via bubbling */ }
  });

  listEl.addEventListener('pointermove', (e) => {
    if (!dragEl) return;
    e.preventDefault();
    // Target slot = how many other rows have their midpoint above the pointer.
    // This is absolute (not incremental), so fast drags and repeated moves over
    // the same row behave correctly, and a no-op move never blocks the next one.
    const others = [...listEl.querySelectorAll('.topic-row')].filter((row) => row !== dragEl);
    let slot = 0;
    for (const row of others) {
      const r = row.getBoundingClientRect();
      if (e.clientY > r.top + r.height / 2) slot++;
    }
    if (slot < others.length) {
      const ref = others[slot];
      if (dragEl.nextSibling !== ref) listEl.insertBefore(dragEl, ref);
    } else if (listEl.lastElementChild !== dragEl) {
      listEl.appendChild(dragEl);
    }
  });

  const finish = () => {
    if (!dragEl) return;
    dragEl.classList.remove('dragging');
    listEl.classList.remove('drag-active');
    const rows = [...listEl.querySelectorAll('.topic-row')];
    const toIndex = rows.indexOf(dragEl);
    dragEl = null;
    if (toIndex !== -1 && toIndex !== fromIndex) onReorder(fromIndex, toIndex);
  };
  listEl.addEventListener('pointerup', finish);
  listEl.addEventListener('pointercancel', finish);
}

export function topicList(topics, { onMove, onRemove, onReorder, showRank = true } = {}) {
  if (!topics.length) {
    return el('p', { class: 'muted' }, 'No topics yet — pick some below.');
  }
  const list = el('ol', { class: 'topic-list' }, topics.map((topic, index) => {
    const sensitive = isSensitiveTopic(topic);
    return el('li', { class: `topic-row${sensitive ? ' topic-sensitive' : ''}`, dataset: { index: String(index) } }, [
      showRank ? el('span', { class: 'topic-rank' }, String(index + 1)) : null,
      onReorder ? el('span', {
        class: 'drag-handle', role: 'button', title: 'Drag to reorder',
        'aria-label': `Drag to reorder ${topic.label}`,
      }, '⠿') : null,
      el('span', { class: 'topic-icon', 'aria-hidden': 'true' }, iconForTopic(topic)),
      el('span', { class: 'topic-label' }, topic.label),
      sensitive ? el('span', { class: 'topic-warn', title: 'Sensitive topic' }, '⚠') : null,
      el('span', { class: 'topic-actions' }, [
        onMove ? button('▲', { small: true, disabled: index === 0, onClick: () => onMove(index, -1), 'aria-label': 'Raise priority' }) : null,
        onMove ? button('▼', { small: true, disabled: index === topics.length - 1, onClick: () => onMove(index, 1), 'aria-label': 'Lower priority' }) : null,
        onRemove ? button('✕', { small: true, onClick: () => onRemove(index), 'aria-label': `Remove ${topic.label}` }) : null,
      ]),
    ]);
  }));
  if (onReorder) attachDrag(list, onReorder);
  return list;
}

// Constrained or full topic picker. `event` null → standalone (catalog + free
// text). Operates purely through callbacks so it works for stored profiles and
// in-memory drafts alike.
export function topicPicker(ctx, { event, topics, onAdd, onRemove, onMove, onReorder }) {
  const list = Array.isArray(topics) ? topics : [];
  const hasSensitive = list.some((t) => isSensitiveTopic(t));

  const parts = [];
  if (hasSensitive) parts.push(sensitiveNote());

  // Built-in catalog (preset) — only when the event allows defaults.
  const presetsAllowed = !event || event.useDefaults !== false;
  if (presetsAllowed) {
    parts.push(el('div', { class: 'picker-group' }, [
      el('h3', { class: 'picker-heading' }, 'Default topics'),
      ...CATALOG_GROUPS.map((group) => el('div', { class: 'picker-row' }, [
        el('span', { class: 'picker-group-label' }, group.group),
        el('span', { class: 'chip-list' }, group.topics.map((t) =>
          chip(t.label, { icon: t.icon, sensitive: !!t.sensitive, onClick: () => onAdd({ label: t.label, icon: t.icon, kind: 'preset' }) }))),
      ])),
    ]));
  }

  // Host topics (event custom-only row) — these override catalog icons.
  if (event && Array.isArray(event.customTopics) && event.customTopics.length) {
    parts.push(el('div', { class: 'picker-group' }, [
      el('h3', { class: 'picker-heading' }, 'Event topics'),
      el('span', { class: 'chip-list' }, event.customTopics.map((t) =>
        chip(t.label, { icon: t.icon, onClick: () => onAdd({ label: t.label, icon: t.icon, kind: 'host' }) }))),
    ]));
  }

  // Free-text row (emoji + text + Add).
  const freeTextAllowed = !event || !!event.freeText;
  if (freeTextAllowed) {
    const emojiInput = el('input', { class: 'emoji-input', type: 'text', placeholder: 'emoji', 'aria-label': 'Emoji', maxlength: 8 });
    const textInput = el('input', { class: 'text-input', type: 'text', placeholder: 'Add your own topic…', 'aria-label': 'Custom topic' });
    const add = () => {
      const label = textInput.value.trim();
      if (!label) return;
      onAdd({ label, icon: emojiInput.value.trim(), kind: 'custom' });
    };
    textInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    parts.push(el('div', { class: 'picker-group freetext-row' }, [
      el('h3', { class: 'picker-heading' }, 'Your own topics'),
      el('div', { class: 'freetext-controls' }, [emojiInput, textInput, button('Add', { onClick: add, small: true })]),
    ]));
  }

  if (!presetsAllowed && !freeTextAllowed && !(event && event.customTopics?.length)) {
    parts.push(notice('This event has no topics available — the host did not enable defaults, host topics or free text.', 'warn'));
  }

  parts.push(el('div', { class: 'picker-group' }, [
    el('h3', { class: 'picker-heading' }, 'Your topics (order = preference)'),
    topicList(list, { onMove, onRemove, onReorder }),
  ]));

  return el('div', { class: 'topic-picker' }, parts);
}

// ---------- screens ----------
export function profileCard(ctx, {
  profile, event = null, active = false, onToggle = null, onDelete = null, editHref = null,
} = {}) {
  const described = ctx.profiles.describe(profile);
  const validity = event ? profileValidity(profile, event) : { valid: true };
  const name = described.name || (described.isDefault ? 'Default profile' : 'Untitled profile');
  const kids = [
    el('div', { class: 'profile-head' }, [
      el('span', { class: 'profile-name' }, [
        name,
        described.isDefault ? el('span', { class: 'badge badge-soft' }, 'default') : null,
        described.eventId ? el('span', { class: 'badge badge-soft' }, 'event profile') : null,
      ]),
      el('span', { class: 'profile-meta' }, [
        el('span', { class: 'muted' }, `${described.count} topic${described.count === 1 ? '' : 's'}`),
        described.hasSensitive ? el('span', { class: 'topic-warn', title: 'Contains a sensitive topic' }, '⚠') : null,
        el('span', { class: 'profile-actions' }, [
          editHref ? el('a', { class: 'btn btn-small btn-secondary', href: editHref }, 'Edit') : null,
          onDelete ? button('Delete', { small: true, kind: 'danger', onClick: onDelete }) : null,
        ]),
      ]),
    ]),
    validity.valid ? null : notice(invalidReason(validity.reason), 'warn'),
    validity.valid && validity.dropped && validity.dropped.length
      ? notice(`${validity.dropped.length} topic${validity.dropped.length === 1 ? ' will not be sent' : 's will not be sent'} at this event — it does not allow ${validity.dropped.length === 1 ? 'it' : 'them'}. The rest of the profile is sent as usual.`, 'warn')
      : null,
  ];
  const clickable = onToggle && validity.valid;
  return el('div', {
    class: `card profile-card${active ? ' profile-active' : ''}${clickable ? ' profile-clickable' : ''}`,
    onClick: clickable
      ? (e) => {
          // Nested controls (edit link, delete…) must not also toggle the
          // card's selection.
          if (e.target.closest('button, a, input, select')) return;
          onToggle();
        }
      : undefined,
    role: clickable ? 'button' : undefined,
    tabindex: clickable ? '0' : undefined,
  }, kids);
}

function invalidReason(reason) {
  switch (reason) {
    case 'other-event': return 'This profile belongs to another event and cannot be used here.';
    case 'empty': return 'No topics yet — add some before using this profile.';
    case 'topics': return 'None of this profile\u2019s topics are allowed at this event — nothing from it can be sent here.';
    default: return 'This profile cannot be used for this event.';
  }
}

export function lockedScreen(ctx, message) {
  return el('main', { class: 'screen' }, [
    header(ctx),
    section(null, [
      el('div', { class: 'locked-icon', 'aria-hidden': 'true' }, '🔒'),
      el('h1', { class: 'card-title' }, 'Locked'),
      el('p', {}, message),
      el('p', { class: 'muted' }, 'Match codes can only be read by people who scanned the event setup QR for that event. Ask someone at the event to share it.'),
      button('Back to home', { kind: 'primary', onClick: () => ctx.navigate('/') }),
    ], { className: 'center-card' }),
  ]);
}

export function unknownScreen(ctx) {
  return el('main', { class: 'screen' }, [
    header(ctx),
    section(null, [
      el('div', { class: 'locked-icon', 'aria-hidden': 'true' }, '🤔'),
      el('h1', { class: 'card-title' }, 'Not something I recognize'),
      el('p', {}, 'That code could not be read — it may be malformed, or from a different app.'),
      button('Back to home', { kind: 'primary', onClick: () => ctx.navigate('/') }),
    ], { className: 'center-card' }),
  ]);
}