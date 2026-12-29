// Draws stats.svg, activity.svg and snake.svg from real GitHub contributions.
// Runs daily from .github/workflows/stats.yml. Local use: node scripts/stats.mjs data.json
import { readFileSync, writeFileSync } from 'node:fs';

const SANS = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"`;
const ICE = '#8fb8ff', TEXT = '#f0f6fc', DIM = '#8b949e', LINE = '#30363d', BG = '#0d1117';
const save = (name, w, h, title, body) => writeFileSync(new URL(`../assets/${name}.svg`, import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}" ${SANS}><title>${title}</title><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="8" fill="${BG}" stroke="${LINE}"/>${body}</svg>\n`);

async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      query: 'query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}',
      variables: { u: process.env.GITHUB_REPOSITORY_OWNER },
    }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json));
  return json.data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount]));
}
const days = await load();
const nice = (d) => new Date(d).toLocaleString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const span = (a) => (a.length ? (a.length > 1 ? `${nice(a[0])} - ${nice(a.at(-1))}` : nice(a[0])) : 'Start one today');

const total = days.reduce((s, d) => s + d[1], 0);
let run = [], longest = [], current = [];
days.forEach(([d, n], i) => {
  if (n) { run.push(d); if (run.length >= longest.length) longest = [...run]; }
  else if (i < days.length - 1) run = []; // today can still be empty without ending a streak
});
current = run;

// ---- streak card
{
  const col = (x, n, label, sub) => `<text x="${x}" y="82" font-size="34" font-weight="700" fill="${TEXT}">${n}</text><text x="${x}" y="116" font-size="14" fill="${TEXT}">${label}</text><text x="${x}" y="140" font-size="12" fill="${DIM}">${sub}</text>`;
  save('stats', 600, 190, `${total} contributions in the past year, current streak ${current.length}, longest streak ${longest.length}`,
    `<g text-anchor="middle">${col(100, total, 'Total Contributions', 'Past year')}${col(500, longest.length, 'Longest Streak', span(longest))}
<path d="M200 32v126M400 32v126" stroke="${LINE}"/>
<circle cx="300" cy="72" r="38" fill="none" stroke="${LINE}" stroke-width="5"/>
<circle cx="300" cy="72" r="38" fill="none" stroke="${ICE}" stroke-width="5" stroke-linecap="round" stroke-dasharray="200 39" transform="rotate(-60 300 72)"><animateTransform attributeName="transform" type="rotate" from="-60 300 72" to="300 300 72" dur="9s" repeatCount="indefinite"/></circle>
<text x="300" y="83" font-size="30" font-weight="700" fill="${TEXT}">${current.length}</text>
<text x="300" y="138" font-size="14" font-weight="600" fill="${ICE}">Current Streak</text><text x="300" y="160" font-size="12" fill="${DIM}">${span(current)}</text></g>`);
}

// ---- activity graph, last 31 days
{
  const W = 840, H = 300, L = 52, R = 24, T = 58, B = 46, last = days.slice(-31), top = Math.max(4, Math.ceil(Math.max(...last.map((d) => d[1])) / 4) * 4);
  const X = (i) => L + i * (W - L - R) / (last.length - 1), Y = (n) => H - B - n / top * (H - T - B);
  const pts = last.map((d, i) => [X(i), Y(d[1])]);
  // horizontal tangents at every day: smooth, and never dips below zero
  const path = pts.map(([x, y], i) => { if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`; const [a, b] = pts[i - 1], m = ((a + x) / 2).toFixed(1); return `C${m} ${b.toFixed(1)} ${m} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
  const grid = [0, 1, 2, 3, 4].map((k) => { const n = top * k / 4; return `<path d="M${L} ${Y(n)}H${W - R}" stroke="${LINE}" stroke-dasharray="2 5"/><text x="${L - 12}" y="${Y(n) + 4}" text-anchor="end" font-size="12" fill="${DIM}">${n}</text>`; }).join('');
  const ticks = last.map(([d], i) => (i % 5 ? '' : `<text x="${X(i)}" y="${H - 18}" text-anchor="middle" font-size="12" fill="${DIM}">${nice(d)}</text>`)).join('');
  save('activity', W, H, 'Contributions per day over the last 31 days',
    `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${ICE}" stop-opacity=".38"/><stop offset="1" stop-color="${ICE}" stop-opacity="0"/></linearGradient>
<pattern id="d" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0h2v2H0zM2 2h2v2H2z" fill="#fff"/></pattern><mask id="m"><rect width="${W}" height="${H}" fill="url(#d)"/></mask></defs>
<text x="${W / 2}" y="32" text-anchor="middle" font-size="14" font-weight="600" fill="${TEXT}">Contributions, last 31 days</text>${grid}${ticks}
<path d="${path}L${X(last.length - 1)} ${Y(0)}H${L}z" fill="url(#g)" mask="url(#m)"/>
<path d="${path}" fill="none" stroke="${ICE}" stroke-width="2.5" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="2.4s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .2 1"/></path>
${pts.map(([x, y], i) => (last[i][1] ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${BG}" stroke="${TEXT}" stroke-width="2"/>` : '')).join('')}`);
}

// ---- contribution grid with a snake that eats the active days
{
  const P = 15, S = 11, X0 = 24, Y0 = 24, first = new Date(days[0][0]).getUTCDay();
  const cells = days.map(([, n], i) => ({ n, c: Math.floor((i + first) / 7), r: (i + first) % 7 })), cols = cells.at(-1).c + 1;
  const W = X0 * 2 + cols * P - (P - S), H = Y0 * 2 + 7 * P - (P - S), DUR = 34, peak = Math.max(...cells.map((c) => c.n), 1);
  const at = (c, r) => [X0 + c * P, Y0 + r * P], order = (c) => c.c * 7 + (c.c % 2 ? 6 - c.r : c.r), steps = cols * 7 + 6;
  const shade = (n) => (n ? ['#4a5568', '#7f8ea8', '#bccbe4', '#ffffff'][Math.min(3, Math.floor(Math.sqrt(n / peak) * 4))] : '#161b22');
  let d = `M${at(0, 0).join(' ')}`;
  for (let c = 0; c < cols; c++) { d += `V${at(0, c % 2 ? 0 : 6)[1]}`; if (c < cols - 1) d += `H${at(c + 1, 0)[0]}`; }
  const body = cells.map((q) => {
    const [x, y] = at(q.c, q.r), t = (order(q) / (cols * 7 - 1) * 0.94).toFixed(4);
    return `<rect x="${x}" y="${y}" width="${S}" height="${S}" rx="2" fill="${shade(q.n)}">${q.n ? `<animate attributeName="fill" dur="${DUR}s" repeatCount="indefinite" calcMode="discrete" keyTimes="0;${t};.985" values="${shade(q.n)};#161b22;${shade(q.n)}"/>` : ''}</rect>`;
  }).join('');
  const snake = [0, 1, 2, 3, 4].map((k) => { const z = S - k * 1.2, o = (S - z) / 2, lag = k * DUR * 0.94 / (cols * 7 - 1);
    return `<rect x="${o}" y="${o}" width="${z}" height="${z}" rx="3" fill="${ICE}" opacity="0"><set attributeName="opacity" to="${1 - k * 0.13}" begin="${lag.toFixed(3)}s"/><animateMotion dur="${DUR}s" begin="${lag.toFixed(3)}s" repeatCount="indefinite" path="${d}" calcMode="linear" keyPoints="0;1;1" keyTimes="0;.94;1"/></rect>`; }).reverse().join('');
  save('snake', W, H, 'Contribution calendar for the past year, with a snake eating the active days', body + snake);
}
console.log({ total, current: current.length, longest: longest.length });
