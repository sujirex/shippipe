/** System page panels below the calculator (HTML strings: rendered at build, re-rendered on every change). */
import type { SystemData } from '../calculators/systems';
import { f } from './format';
import { esc, svg, text, dim, line as ln } from './svg';
import { crossSection, pumpChart } from './diagrams';

export function sectionSvg(d: SystemData) {
  const W = 340, H = 250, R = 82, cx = 120, cy = 118;
  let b = crossSection(cx, cy, R, d.od, d.wall, `DN${d.dn}`);
  if (d.colour) b = b.replace('class="fluid"', `class="fluid" fill="${d.colour.main}" fill-opacity="0.28"`);
  const ri = R * (d.id / d.od);
  b += dim(cx - R, cy + R + 18, cx + R, cy + R + 18, `OD ${f(d.od, 1)}`, 12);
  b += dim(cx - ri, cy - 26, cx + ri, cy - 26, `ID ${f(d.id, 1)}`, -6);
  b += ln(cx + ri, cy + 44, cx + R + 22, cy + 44, 'dim') + text(cx + R + 26, cy + 48, `t ${f(d.wall, 2)}`, 'mono');
  b += text(cx + R + 26, cy - 40, d.schedule, 'mono') + text(cx + R + 26, cy - 24, d.nps, 'cap');
  return svg(W, H, `Cross-section DN${d.dn} ${d.schedule}`, b);
}

export function curveSvg(d: SystemData) {
  if (d.air) return svg(420, 250, 'Compressed air', text(210, 125, 'Compressor duty: see the line results', 'cap mid'));
  return pumpChart(420, 250, d.Q, d.H, d.Hs, d.pumpKind !== 'centrifugal', false);
}

export function lossesHtml(d: SystemData) {
  if (!d.losses.length) return '<p class="muted small">Line losses for air are in the results above.</p>';
  const total = d.losses.reduce((s, x) => s + x.dp, 0) || 1;
  return `<table class="tbl"><thead><tr><th>Element</th><th class="num">No.</th><th class="num">K each</th><th class="num">Δp, bar</th><th>Share</th></tr></thead><tbody>` +
    d.losses.map((x) => `<tr><td>${esc(x.label)}</td><td class="num">${x.n}</td><td class="num">${x.K ? f(x.K, 2) : '—'}</td><td class="num">${f(x.dp, 3)}</td>` +
      `<td><span class="share"><span style="width:${Math.min(100, (x.dp / total) * 100).toFixed(1)}%"></span></span></td></tr>`).join('') +
    `<tr class="tot"><td>Total</td><td></td><td></td><td class="num">${f(total, 3)}</td><td></td></tr></tbody></table>`;
}

export function bomHtml(d: SystemData) {
  return `<table class="tbl"><thead><tr><th class="num">No.</th><th>Item</th><th class="num">Qty</th><th>Unit</th><th>Specification</th></tr></thead><tbody>` +
    `<tr class="hl"><td class="num">0</td><td>Pipe DN${d.dn} ${esc(d.schedule)}</td><td class="num">${f(d.L * 1.1, 0)}</td><td>m</td><td>Main run + 10 % · ≈ ${f(d.mass * 1.1, 0)} kg</td></tr>` +
    d.bom.map(([item, q, u, spec], i) => `<tr><td class="num">${i + 1}</td><td>${esc(item)}</td><td class="num">${q}</td><td>${esc(u)}</td><td>${esc(spec)}</td></tr>`).join('') +
    '</tbody></table>';
}

export function bomCsv(d: SystemData) {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [['No.', 'Item', 'Qty', 'Unit', 'Specification'], [0, `Pipe DN${d.dn} ${d.schedule}`, Math.round(d.L * 1.1), 'm', 'Main run + 10 %'],
    ...d.bom.map(([a, b, c, e], i) => [i + 1, a, b, c, e])];
  return '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n');
}
