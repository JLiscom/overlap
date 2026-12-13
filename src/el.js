// Tiny DOM helper. Builds elements from (tag, props?, ...children).
// Children are deep-flattened; null/undefined/false/true children are filtered.
// No innerHTML here — the only sanctioned innerHTML use is the trusted QR SVG
// string, handled in components.js (qrPanel).

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set([
  'svg', 'path', 'circle', 'rect', 'g', 'line', 'polygon', 'title', 'desc',
]);

function flatten(nodes, out) {
  for (const n of nodes) {
    if (n == null || n === false || n === true) continue;
    if (Array.isArray(n)) flatten(n, out);
    else out.push(n);
  }
  return out;
}

export function el(tag, props, ...children) {
  const kids = flatten(children, []);
  let node;
  if (typeof Node !== 'undefined' && tag instanceof Node) return tag; // already an element/text node
  if (SVG_TAGS.has(tag)) {
    node = document.createElementNS(SVG_NS, tag);
  } else {
    node = document.createElement(tag);
  }
  if (props && typeof props === 'object') {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class' || key === 'className') {
        // SVG elements expose className as a read-only SVGAnimatedString.
        if (node.namespaceURI === SVG_NS) node.setAttribute('class', value);
        else node.className = value;
      } else if (key === 'dataset') {
        for (const [k, v] of Object.entries(value)) if (v != null) node.dataset[k] = String(v);
      } else if (key === 'style') {
        for (const [k, v] of Object.entries(value)) node.style[k] = v;
      } else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key === 'textContent') node.textContent = value;
      else node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const kid of kids) {
    node.append(kid && typeof kid === 'object' && kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

// SVG-logo helper: builds an <svg> tree with proper namespace handling.
export function svgEl(tag, attrs = {}, children = []) {
  return el(tag, attrs, children);
}