// Edit these lines, then run: node scripts/typing.mjs
import { writeFileSync } from 'node:fs';
const LINES = ['turning messy data into decisions', 'python + machine learning', 'build it. break it. ship it.'];

const W = 600, H = 44, CH = 12.6, EACH = 5.5, DUR = EACH * LINES.length;
const body = LINES.map((line, i) => {
  const text = '> ' + line, n = text.length, x = (W - n * CH) / 2, times = [], widths = [];
  const add = (t, k) => { times.push(((i * EACH + t) / DUR).toFixed(4)); widths.push(k); };
  if (i) { times.push('0'); widths.push(0); }
  for (let k = 0; k <= n; k++) add(k * 0.065, k);
  for (let k = n - 1; k >= 0; k--) add(4.4 + (n - 1 - k) * 0.028, k);
  const anim = (attr, f) => `<animate attributeName="${attr}" dur="${DUR}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${times.join(';')}" values="${widths.map(f).join(';')}"/>`;
  const seen = `<animate attributeName="opacity" dur="${DUR}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${i ? `0;${(i / LINES.length).toFixed(4)};` : '0;'}${i < LINES.length - 1 ? ((i + 1) / LINES.length).toFixed(4) : '1'}" values="${i ? '0;1;' : '1;'}${i < LINES.length - 1 ? 0 : 1}"/>`;
  return `<clipPath id="c${i}"><rect x="${x}" width="0" height="${H}">${anim('width', (k) => (k * CH).toFixed(1))}</rect></clipPath>
<g opacity="0">${seen}<text x="${x}" y="29" textLength="${(n * CH).toFixed(1)}" clip-path="url(#c${i})">${text.replace('>', '&gt;')}</text><rect class="k" x="${x}" y="11" width="10" height="23">${anim('x', (k) => (x + k * CH + 2).toFixed(1))}</rect></g>`;
}).join('\n');
writeFileSync(new URL('../assets/typing.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${LINES.join('. ')}">
<style>text{font:500 21px ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",Menlo,monospace;fill:#f0f6fc;white-space:pre}.k{fill:#8fb8ff;animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}@media(prefers-color-scheme:light){text{fill:#1f2328}.k{fill:#0969da}}</style>
${body}
</svg>
`);
