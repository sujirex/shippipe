/** Project overview: computes all 12 systems from saved inputs (or defaults) and renders the panels. */
import { systemSpecs } from '../calculators/systems';
import type { SystemData } from '../calculators/systems';
import type { Values } from '../calculators/types';
import { f } from './format';
import { esc, svg, text } from './svg';

export interface Row { slug: string; title: string; status: string; verdict: string; d: SystemData | null; edited: boolean }

export function computeAll(saved: Record<string, Values> = {}): Row[] {
  return systemSpecs.map((spec) => {
    const defaults: Values = Object.fromEntries(spec.inputs.map((i) => [i.id, i.default]));
    const mine = saved[spec.slug!];
    const values = mine ? { ...defaults, ...mine } : defaults;
    const r = spec.compute(values);
    return 'error' in r
      ? { slug: spec.slug!, title: spec.title.replace(/ System$/, ''), status: 'fail', verdict: r.error, d: null, edited: !!mine }
      : { slug: spec.slug!, title: spec.title.replace(/ System$/, ''), status: r.status, verdict: r.verdict, d: r.data as unknown as SystemData, edited: !!mine };
  });
}

export function kpis(rows: Row[]) {
  const ok = rows.filter((r) => r.d);
  return {
    kw: ok.reduce((s, r) => s + (r.d!.motor ?? 0), 0),
    steel: ok.reduce((s, r) => s + r.d!.mass, 0),
    full: ok.reduce((s, r) => s + r.d!.full, 0),
    checks: rows.filter((r) => r.status !== 'pass').length,
    bom: ok.reduce((s, r) => s + r.d!.bom.length + 1, 0),
  };
}

export function tableHtml(rows: Row[]) {
  const badge = (s: string) => `<span class="st ${s}">${s === 'pass' ? 'OK' : s === 'warn' ? 'CHECK' : s === 'fail' ? 'FAIL' : '—'}</span>`;
  return `<table class="tbl"><thead><tr><th>System</th><th>Status</th><th class="num">Flow</th><th>Main</th><th class="num">Velocity</th><th class="num">Δp, bar</th><th class="num">Head, m</th><th class="num">Motor, kW</th><th class="num">NPSHa, m</th><th class="num">Steel, kg</th></tr></thead><tbody>` +
    rows.map((r) => {
      const d = r.d;
      if (!d) return `<tr><td><a href="/systems/${r.slug}/">${esc(r.title)}</a></td><td>${badge('fail')}</td><td colspan="8">${esc(r.verdict)}</td></tr>`;
      return `<tr><td><a href="/systems/${r.slug}/">${esc(r.title)}</a>${r.edited ? ' <span class="ed" title="Changed on the system page">edited</span>' : ''}</td><td>${badge(r.status)}</td>` +
        `<td class="num">${f(d.Q, 1)} ${d.air ? 'Nm³/h' : 'm³/h'}</td><td class="mono">DN${d.dn} ${esc(d.schedule)}</td><td class="num">${f(d.v, 2)}</td>` +
        `<td class="num">${f(d.dp + d.dpS, 2)}</td><td class="num">${d.air ? '—' : f(d.H, 1)}</td><td class="num">${d.motor ?? '—'}</td>` +
        `<td class="num">${d.npsha === null ? '—' : f(d.npsha, 1)}</td><td class="num">${f(d.mass, 0)}</td></tr>`;
    }).join('') + '</tbody></table>';
}

/** Horizontal bars: motor power per system */
export function powerSvg(rows: Row[]) {
  const list = rows.filter((r) => r.d && !r.d.air), W = 520, rowH = 24, H = 30 + list.length * rowH, x0 = 150, w = W - x0 - 70;
  const max = Math.max(1, ...list.map((r) => r.d!.motor ?? 0));
  let b = '';
  list.forEach((r, i) => {
    const y = 18 + i * rowH, kw = r.d!.motor ?? 0;
    b += text(x0 - 8, y + 12, r.title.replace(/ — .*/, '').replace('Cooling — ', 'Cooling '), 'legend end');
    b += `<rect x="${x0}" y="${y + 2}" width="${((kw / max) * w).toFixed(1)}" height="14" rx="4" class="barref"/>`;
    b += text(x0 + (kw / max) * w + 6, y + 13, `${kw} kW`, 'mono small');
  });
  return svg(W, H, 'Pump motor power by system', b);
}

/** Dot plot: actual velocity inside each system's design band */
export function velocitySvg(rows: Row[]) {
  const list = rows.filter((r) => r.d), W = 520, rowH = 24, H = 40 + list.length * rowH, x0 = 150, w = W - x0 - 20;
  let b = '';
  list.forEach((r, i) => {
    const d = r.d!, y = 18 + i * rowH, max = d.vMax * 1.5, X = (v: number) => x0 + Math.min(1, v / max) * w;
    b += text(x0 - 8, y + 12, r.title.replace(/ — .*/, '').replace('Cooling — ', 'Cooling '), 'legend end');
    b += `<rect x="${x0}" y="${y + 6}" width="${w}" height="6" rx="3" class="vtrack"/>`;
    b += `<rect x="${X(d.vMin).toFixed(1)}" y="${y + 4}" width="${(X(d.vMax) - X(d.vMin)).toFixed(1)}" height="10" rx="3" class="vband"/>`;
    const ok = (d.air || d.v >= d.vMin) && d.v <= d.vMax;
    b += `<circle cx="${X(d.v).toFixed(1)}" cy="${y + 9}" r="5.5" class="${ok ? 'vok' : 'vbad'}"/>`;
  });
  b += text(x0, H - 6, '0', 'legend') + text(x0 + w, H - 6, '1.5 × band top', 'legend end');
  return svg(W, H, 'Velocity of each system against its design band', b);
}

export function combinedCsv(rows: Row[]) {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const out: (string | number)[][] = [['System', 'No.', 'Item', 'Qty', 'Unit', 'Specification']];
  for (const r of rows) {
    if (!r.d) continue;
    out.push([r.title, 0, `Pipe DN${r.d.dn} ${r.d.schedule}`, Math.round(r.d.L * 1.1), 'm', 'Main run + 10 %']);
    r.d.bom.forEach(([a, b, c, e], i) => out.push([r.title, i + 1, a, b, c, e]));
  }
  return '﻿' + out.map((x) => x.map(q).join(',')).join('\r\n');
}
