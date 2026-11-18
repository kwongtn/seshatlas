// A standalone HTML page of one report snapshot, for the subject export (M9, docs/handoffs/m9-contracts.md section 7).
// No template engine and no script: the page is built from the frozen `ReportContent` by string concatenation, every
// value goes through `escapeHtml`, the Content-Security-Policy meta forbids everything but inline style, and nothing
// is fetched (card images are never embedded: the report names the cards). Text is shown as written (P2: the app adds
// no words of its own beyond the fixed labels).
import type { ReportContent } from '@seshatlas/core';

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

const MODES: Readonly<Record<string, string>> = {
  in_person: 'In person',
  online: 'Online',
  email: 'Email',
  recorded: 'Recorded',
};

const STYLE = `
body{font:16px/1.5 system-ui,sans-serif;color:#1a1a1a;background:#fff;margin:0}
main{max-width:46rem;margin:0 auto;padding:2rem 1rem}
h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.15rem;margin:1.75rem 0 .5rem;border-bottom:1px solid #ccc}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.25rem 1rem}dt{font-weight:600}dd{margin:0}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.25rem .5rem;border-bottom:1px solid #ddd}
.text{white-space:pre-wrap;overflow-wrap:anywhere;margin:.25rem 0}
.meta{color:#555;margin:0}
@media print{main{padding:0}h2{break-after:avoid}li,tr{break-inside:avoid}}
`;

const e = escapeHtml;
const text = (s: string) => `<p class="text">${e(s)}</p>`;
const row = (label: string, value: string) => `<dt>${e(label)}</dt><dd>${e(value)}</dd>`;

export function renderReportHtml(c: ReportContent): string {
  const s = c.session;
  const fee = s.fee
    ? `${s.fee.amount.toFixed(2)}${s.fee.currency ? ` ${s.fee.currency}` : ''}`
    : null;
  const facts = [
    row('Client', c.client.name),
    row('Date', `${s.occurred_at} (${s.tz})`),
    s.duration_min === null ? '' : row('Duration', `${s.duration_min} min`),
    row('Mode', MODES[s.mode] ?? s.mode),
    fee === null ? '' : row('Fee', fee),
  ].join('');
  const spread = c.spread
    ? `<h2>${e(c.spread.name)}</h2><table><tbody>${c.spread.positions
        .map(
          (p) =>
            `<tr><th scope="row">${e(p.label ?? p.key)}</th><td>${e(p.card_name)}</td><td>${e(p.orientation)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  const interpretations = c.interpretations.length
    ? `<h2>Interpretation</h2><ol>${c.interpretations.map((i) => `<li>${text(i.body)}</li>`).join('')}</ol>`
    : '';
  const followups = c.followups?.length
    ? `<h2>Follow-ups</h2><ul>${c.followups.map((f) => `<li>${text(f.text)}</li>`).join('')}</ul>`
    : '';
  const disclaimers = c.disclaimers.map((d) => `<h2>${e(d.title)}</h2>${text(d.body)}`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(c.title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>${e(c.title)}</h1>
<p class="meta">${e(c.practitioner_name ?? '')}</p>
<dl>${facts}</dl>
${spread}
${c.summary ? `<h2>Summary</h2>${text(c.summary)}` : ''}
${interpretations}
${followups}
${disclaimers}
<p class="meta">Created ${e(c.created_at)}</p>
</main>
</body>
</html>
`;
}
