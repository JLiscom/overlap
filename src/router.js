// Hash-based routing (no server rewrites; GitHub-Pages safe). Incoming payloads
// (`#i=…`) are a special "incoming" state intercepted before routing by app.js.

import { PAYLOAD_FRAGMENT_PREFIX } from './constants.js';

const ROUTES = [
  { path: '/', view: 'home' },
  { path: '/profile/new', view: 'profile-new' },
  { path: '/profile/:id', view: 'profile-edit' },
  { path: '/event/new', view: 'event-new' },
  { path: '/event/:id', view: 'event' },
  { path: '/event/:id/profile/:profileId', view: 'event-profile' },
  { path: '/transfer', view: 'transfer' },
  { path: '/settings', view: 'settings' },
];

export function createRouter({ win }) {
  function rawHash() {
    return win.location.hash || '';
  }

  function currentPath() {
    const hash = rawHash();
    if (!hash || hash === '#') return '/';
    let path = hash.startsWith('#') ? hash.slice(1) : hash;
    path = path.split('?')[0];
    if (!path.startsWith('/')) path = '/' + path;
    return path || '/';
  }

  function matchPath(path) {
    const segments = path.split('/').filter(Boolean);
    for (const route of ROUTES) {
      const routeSegments = route.path.split('/').filter(Boolean);
      if (routeSegments.length !== segments.length) continue;
      const params = {};
      let ok = true;
      for (let i = 0; i < routeSegments.length; i++) {
        if (routeSegments[i].startsWith(':')) {
          params[routeSegments[i].slice(1)] = decodeURIComponent(segments[i]);
        } else if (routeSegments[i] !== segments[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return { view: route.view, params, path: route.path };
    }
    return null;
  }

  function current() {
    if (rawHash().startsWith(PAYLOAD_FRAGMENT_PREFIX)) {
      return { view: 'incoming', params: {}, path: rawHash() };
    }
    const path = currentPath();
    const matched = matchPath(path);
    if (matched) return matched;
    return { view: 'not-found', params: {}, path };
  }

  function navigate(to) {
    const target = '#' + (to.startsWith('/') ? to : '/' + to);
    if (rawHash() === target) return false; // no hashchange will fire
    win.location.hash = target;
    return true;
  }

  function onChange(fn) {
    win.addEventListener('hashchange', () => fn(current()));
  }

  return { current, navigate, onChange, routes: ROUTES, currentPath };
}