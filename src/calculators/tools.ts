import type { CalculatorSpec, Status } from './types';
import { f, num } from '../lib/format';
import { svg, tag, text, line as ln, circle, dim, arrow, poly, path, esc } from '../lib/svg';
import { axes, plot, sx, sy, nice, type Axes } from '../lib/charts';
import { FITTINGS, MATERIALS, PIPES, SCHEDULES, FLUIDS } from '../lib/data';
import {
  requiredId, selectPipe, velocity, pipeMass, contentsMass, line, pump,
  npsh, waterVapour, wallB313, mawpB313, expansion, hammer, airLine, bilgeRule, pipeOf, G,
} from '../lib/hydraulics';
import { crossSection, pumpChart } from '../lib/diagrams';
import { classify, MEDIA, type Medium } from '../lib/pipeclass';
import { dnInput, schInput, fluidInputs, materialInput, fluidOf, materialOf, schOf, pipeOfInput } from './common';

const T = 'Tools';

/* ================================================================== */
/* 1. Pipe sizing                                                       */
/* ================================================================== */
export const sizingSpec: CalculatorSpec = {
  key: 'pipe-sizing', base: 'tools', title: 'Pipe Sizing', section: T,
  summary: 'Flow and target velocity → standard ASME B36.10M size · weight · contents',
  description: 'Marine pipe sizing calculator: required bore from flow and velocity, the standard ASME B36.10M pipe size and schedule, actual velocity, steel weight and contents per metre.',
  valueCount: 12, stepCount: 4, hasSide: true,
  inputs: [
    { kind: 'number', id: 'Q', label: 'Flow Q', unit: 'm³/h', default: 150, min: 0.01, step: 1, callout: 1 },
    { kind: 'number', id: 'v', label: 'Velocity limit v', unit: 'm/s', default: 2.5, min: 0.1, max: 40, step: 0.1, callout: 2, hint: 'Largest velocity allowed · sea water 1.5–3 · oils 0.5–1.5 · air 8–20' },
    schInput('SCH 40'),
    ...fluidInputs('sw'),
    materialInput('cs'),
  ],
  compute(v) {
    const Q = num(v.Q), vt = num(v.v), fl = fluidOf(v), m = materialOf(v);
    if (!Q || Q <= 0) return { error: 'Enter a flow greater than 0' };
    if (!vt || vt <= 0) return { error: 'Enter a target velocity greater than 0' };
    if (!(fl.rho > 0)) return { error: 'Enter the fluid density' };
    const req = requiredId(Q, vt), p = selectPipe(req, schOf(v));
    if (!p) return { error: `Needs a bore of ${f(req, 0)} mm — larger than DN500; split the flow or raise the velocity` };
    const va = velocity(Q, p.id), w = pipeMass(p.od, p.wall, m.dens), c = contentsMass(p.id, fl.rho);
    const idx = PIPES.findIndex((x) => x.dn === p.dn), smaller = idx > 0 ? pipeOf(PIPES[idx - 1], p.schedule) : null;
    const vs = smaller ? velocity(Q, smaller.id) : null;
    return {
      status: 'info',
      verdict: `DN${p.dn} (${p.nps}) ${p.schedule} gives ${f(va, 2)} m/s`,
      detail: smaller ? `DN${smaller.dn} would run at ${f(vs!, 2)} m/s — above the ${f(vt, 1)} m/s limit` : 'Smallest size in the table',
      hero: { label: 'Pipe size', value: `DN${p.dn}`, unit: p.schedule, sub: '' },
      side: { label: 'Actual velocity', value: f(va, 2), sub: `m/s · limit ${f(vt, 1)}` },
      values: [
        { group: 'Pipe', label: 'Required bore', value: f(req, 1), unit: 'mm' },
        { group: 'Pipe', label: 'Outside Ø', value: f(p.od, 1), unit: 'mm' },
        { group: 'Pipe', label: 'Wall', value: f(p.wall, 2), unit: 'mm' },
        { group: 'Pipe', label: 'Bore', value: f(p.id, 2), unit: 'mm' },
        { group: 'Pipe', label: 'Flow area', value: f(p.area * 1e4, 1), unit: 'cm²' },
        { group: 'Flow', label: 'Actual velocity', value: f(va, 2), unit: 'm/s' },
        { group: 'Flow', label: 'Velocity head', value: f(va * va / (2 * G), 3), unit: 'm' },
        { group: 'Flow', label: 'Mass flow', value: f((Q / 3600) * fl.rho, 2), unit: 'kg/s' },
        { group: 'Weight per metre', label: `Empty (${m.name.split(',')[0]})`, value: f(w, 2), unit: 'kg/m' },
        { group: 'Weight per metre', label: 'Contents', value: f(c, 2), unit: 'kg/m' },
        { group: 'Weight per metre', label: 'Full', value: f(w + c, 2), unit: 'kg/m' },
        { group: 'Weight per metre', label: 'Volume', value: f(p.area * 1000, 2), unit: 'L/m' },
      ],
      steps: [
        { expr: `d = √(4·Q / (π·v)) = √(4·${f(Q / 3600, 4)} / (π·${f(vt, 2)}))`, result: `${f(req, 1)} mm` },
        { expr: `smallest ${p.schedule} bore ≥ d: DN${p.dn}, ID = ${f(p.od, 1)} − 2·${f(p.wall, 2)}`, result: `${f(p.id, 2)} mm` },
        { expr: `v = Q / A = ${f(Q / 3600, 4)} / ${f(p.area, 5)}`, result: `${f(va, 2)} m/s` },
        { expr: `m = π/4·(OD² − ID²)·ρ_pipe = π/4·(${f(p.od / 1000, 4)}² − ${f(p.id / 1000, 4)}²)·${m.dens}`, result: `${f(w, 2)} kg/m` },
      ],
      data: { dn: p.dn },
    };
  },
  diagram(v, r) {
    const p = r ? pipeOfInput({ dn: (r.data as { dn: number }).dn, sch: v.sch }) : null;
    const W = 680, H = 280;
    if (!p) return svg(W, H, 'Pipe cross-section', text(W / 2, H / 2, 'Enter flow and velocity', 'cap mid'));
    const R = 105, cx = 170, cy = 140;
    let b = crossSection(cx, cy, R, p.od, p.wall, `DN${p.dn}`);
    const ri = R * (p.id / p.od);
    b += dim(cx - R, cy + R + 22, cx + R, cy + R + 22, `OD ${f(p.od, 1)}`, 12);
    b += dim(cx - ri, cy - 30, cx + ri, cy - 30, `ID ${f(p.id, 1)}`, -6);
    b += ln(cx + ri, cy + 52, cx + R + 46, cy + 52, 'dim') + text(cx + R + 50, cy + 56, `wall ${f(p.wall, 2)} mm`, 'mono');
    // side elevation with velocity profile
    const x0 = 340, x1 = 650, top = cy - 55, bot = cy + 55;
    b += `<rect x="${x0}" y="${top - 10}" width="${x1 - x0}" height="10" class="body"/><rect x="${x0}" y="${bot}" width="${x1 - x0}" height="10" class="body"/>`;
    b += `<rect x="${x0}" y="${top}" width="${x1 - x0}" height="${bot - top}" class="fluid"/>`;
    const va = velocity(num(v.Q) ?? 0, p.id), mid = (x0 + x1) / 2;
    for (let i = -4; i <= 4; i++) {
      const y = cy + (i * (bot - top)) / 10, len = 70 * (1 - (Math.abs(i) / 5) ** 7);   // turbulent profile ~ flat
      b += arrow(mid - len / 2, y, mid + len / 2, y, 1);
    }
    b += tag(1, x0 + 18, top + 18) + tag(2, mid, top - 26);
    b += text(mid + 46, top - 22, `v = ${f(va, 2)} m/s`, 'mono');
    b += text(x0, bot + 34, `${f(num(v.Q) ?? 0, 1)} m³/h · ${p.schedule}`, 'cap');
    return svg(W, H, `Cross-section of DN${p.dn} ${p.schedule} pipe`, b);
  },
  note: 'Dimensions are ASME B36.10M wrought-steel schedules. Copper-nickel (EEMUA 144), stainless (B36.19M) and GRP use their own size series — check the bore against the maker\'s table.',
  next: [{ href: '/tools/pressure-drop/', label: 'Pressure drop for this pipe' }, { href: '/tools/wall-thickness/', label: 'Check the wall thickness' }],
};

/* ================================================================== */
/* 2. Pressure drop                                                     */
/* ================================================================== */
const FIT_IDS = FITTINGS.map((x) => x.key);
export const dropSpec: CalculatorSpec = {
  key: 'pressure-drop', base: 'tools', title: 'Pressure Drop', section: T,
  summary: 'Darcy–Weisbach with Colebrook–White · fittings by equivalent length · equipment losses',
  description: 'Pipe pressure drop calculator for marine systems: Darcy–Weisbach friction with the Colebrook–White factor, fitting losses from equivalent lengths (K = L/D·f_T), equipment losses and elevation.',
  valueCount: 14, stepCount: 6, hasSide: true,
  inputs: [
    { kind: 'number', id: 'Q', label: 'Flow Q', unit: 'm³/h', default: 150, min: 0.01, step: 1, callout: 1 },
    dnInput(200, 2), schInput('SCH 40'),
    { kind: 'number', id: 'L', label: 'Straight length L', unit: 'm', default: 80, min: 0, step: 1, callout: 3 },
    { kind: 'number', id: 'dz', label: 'Rise in elevation Δz', unit: 'm', default: 0, step: 0.5, callout: 4, hint: 'End above start = positive' },
    { kind: 'number', id: 'eq', label: 'Equipment loss', unit: 'bar', default: 0, min: 0, step: 0.05, hint: 'Filters, coolers, BWTS…' },
    ...fluidInputs('sw'),
    materialInput('cs'),
    ...FITTINGS.map((x): CalculatorSpec['inputs'][number] => ({
      kind: 'number', id: `n_${x.key}`, label: x.label, unit: '×', step: 1, min: 0,
      default: ({ el90: 10, teeR: 4, bfly: 4, gate: 2, check: 1, strainer: 1, entry: 1, exit: 1 } as Record<string, number>)[x.key] ?? 0,
    })),
  ],
  compute(v) {
    const Q = num(v.Q), L = num(v.L), dz = num(v.dz) ?? 0, eq = num(v.eq) ?? 0, p = pipeOfInput(v), fl = fluidOf(v), m = materialOf(v);
    if (!Q || Q <= 0) return { error: 'Enter a flow greater than 0' };
    if (L === null || L < 0) return { error: 'Enter the straight pipe length' };
    if (!p) return { error: 'Choose a pipe size' };
    if (!(fl.rho > 0) || !(fl.nu > 0)) return { error: 'Enter density and viscosity' };
    const fittings = Object.fromEntries(FIT_IDS.map((k) => [k, Math.max(0, Math.round(num(v[`n_${k}`]) ?? 0))]));
    const r = line({ Q, id: p.id, L, rho: fl.rho, nu: fl.nu, rough: m.rough, fittings, equipBar: eq });
    const dzBar = (dz * fl.rho * G) / 1e5, total = r.dp + dzBar;
    const grad = L > 0 ? (r.dpPipe / L) * 100 : 0;
    const Leq = r.Kfit / r.f * (p.id / 1000);
    const status: Status = r.v > 4.5 ? 'warn' : 'info';
    return {
      status,
      verdict: `${f(total, 3)} bar from inlet to outlet${r.v > 4.5 ? ' — velocity is high' : ''}`,
      detail: `${r.regime[0].toUpperCase() + r.regime.slice(1)} flow · Re ${f(r.Re, 0)} · f = ${f(r.f, 4)}`,
      hero: { label: 'Total pressure drop', value: f(total, 3), unit: 'bar', sub: '' },
      side: { label: 'Head loss', value: f(r.hf + dz, 2), sub: 'm of fluid' },
      values: [
        { group: 'Flow', label: 'Velocity', value: f(r.v, 2), unit: 'm/s' },
        { group: 'Flow', label: 'Reynolds number', value: f(r.Re, 0), unit: '' },
        { group: 'Flow', label: 'Friction factor f', value: f(r.f, 4), unit: '' },
        { group: 'Flow', label: 'f_T (fully turbulent)', value: f(r.fT, 4), unit: '' },
        { group: 'Flow', label: 'Relative roughness', value: (r.eD).toExponential(2), unit: '' },
        { group: 'Losses', label: 'Straight pipe', value: f(r.dpPipe, 3), unit: 'bar' },
        { group: 'Losses', label: 'Fittings (ΣK ' + f(r.Kfit, 2) + ')', value: f(r.dpFit, 3), unit: 'bar' },
        { group: 'Losses', label: 'Equipment', value: f(eq, 3), unit: 'bar' },
        { group: 'Losses', label: 'Elevation', value: f(dzBar, 3), unit: 'bar' },
        { group: 'Losses', label: 'Total', value: f(total, 3), unit: 'bar' },
        { group: 'Per length', label: 'Gradient', value: f(grad, 3), unit: 'bar/100 m' },
        { group: 'Per length', label: 'Fittings as pipe', value: f(Leq, 1), unit: 'm' },
        { group: 'Per length', label: 'Head loss, friction', value: f(r.hf, 2), unit: 'm' },
        { group: 'Per length', label: 'Bore', value: f(p.id, 1), unit: 'mm' },
      ],
      steps: [
        { expr: `v = Q/A = ${f(Q / 3600, 4)} / ${f(p.area, 5)}`, result: `${f(r.v, 3)} m/s` },
        { expr: `Re = v·D/ν = ${f(r.v, 3)}·${f(p.id / 1000, 4)} / ${fl.nu}e-6`, result: f(r.Re, 0) },
        { expr: `Colebrook: 1/√f = −2·log(ε/3.7D + 2.51/(Re√f)), ε = ${m.rough} mm`, result: `f = ${f(r.f, 4)}` },
        { expr: `Δp_pipe = f·(L/D)·ρv²/2 = ${f(r.f, 4)}·(${f(L, 0)}/${f(p.id / 1000, 4)})·${f(fl.rho * r.v * r.v / 2, 0)} Pa`, result: `${f(r.dpPipe, 3)} bar` },
        { expr: `Δp_fit = ΣK·ρv²/2, K = (L/D)·f_T, ΣK = ${f(r.Kfit, 2)}`, result: `${f(r.dpFit, 3)} bar` },
        { expr: `Δp = pipe + fittings + equipment + ρgΔz`, result: `${f(total, 3)} bar` },
      ],
      data: { per: r.perFitting.map((x) => ({ s: FITTINGS.find((y) => y.key === x.key)!.short, n: x.n, h: x.h })), pipe: r.dpPipe, fit: r.dpFit, eq, dz: dzBar, rho: fl.rho },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 300;
    if (!r) return svg(W, H, 'Pressure along the line', text(W / 2, H / 2, 'Enter the line data', 'cap mid'));
    const d = r.data as { per: { s: string; n: number; h: number }[]; pipe: number; fit: number; eq: number; dz: number; rho: number };
    const toBar = (h: number) => (h * d.rho * G) / 1e5;
    const items = d.per.flatMap((x) => Array.from({ length: Math.min(x.n, 4) }, () => ({ s: x.s, dp: toBar(x.h) / x.n * (x.n / Math.min(x.n, 4)) })));
    if (d.eq > 0) items.push({ s: 'Equip.', dp: d.eq });
    const total = d.pipe + d.fit + d.eq + d.dz;
    const a: Axes = { x0: 70, y0: 40, w: 580, h: 170, xmax: 1, ymax: nice(Math.max(total, 1e-3) * 1.15) };
    let b = axes(a, 'distance along the line →', 'cumulative Δp, bar', () => '', (y) => f(y, y < 1 ? 2 : 1));
    // pipe strip
    const py = 250;
    b += `<rect x="${a.x0}" y="${py - 7}" width="${a.w}" height="14" rx="7" class="fluid"/>` + tag(1, a.x0 - 22, py) + tag(3, a.x0 + a.w / 2, py + 22);
    const n = items.length, seg = a.w / (n + 1);
    let cum = 0; const ptsL: [number, number][] = [[a.x0, sy(a, 0)]];
    const pipePer = d.pipe / (n + 1);
    for (let i = 0; i < n; i++) {
      const X = a.x0 + seg * (i + 1);
      cum += pipePer; ptsL.push([X, sy(a, cum)]);
      cum += items[i].dp; ptsL.push([X, sy(a, cum)]);
      b += circle(X, py, 6, 'body') + text(X, py - 13, items[i].s, 'legend mid');
    }
    cum += pipePer; ptsL.push([a.x0 + a.w, sy(a, cum)]);
    if (d.dz) { cum += d.dz; ptsL.push([a.x0 + a.w, sy(a, cum)]); }
    b += `<polyline points="${ptsL.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" class="curve"/>`;
    b += text(a.x0 + a.w - 4, sy(a, total) - 8, `${f(total, 3)} bar`, 'mono end');
    return svg(W, H, 'Cumulative pressure drop along the pipe with fittings', b);
  },
  note: 'Fitting losses use typical equivalent lengths (two-K style, K = L/D · f_T) — use manufacturer data for valves and strainers where you have it. Friction factor from Colebrook–White (turbulent), 64/Re (laminar) and a linear blend between Re 2300 and 4000.',
  next: [{ href: '/tools/pump-power/', label: 'Pump head and motor' }, { href: '/tools/npsh/', label: 'NPSH on the suction side' }],
};

/* ================================================================== */
/* 3. Pump head & power                                                 */
/* ================================================================== */
export const pumpSpec: CalculatorSpec = {
  key: 'pump-power', base: 'tools', title: 'Pump Head & Power', section: T,
  summary: 'Total head · hydraulic, shaft and motor power · IEC motor size · duty point on the system curve',
  description: 'Pump head and power calculator: total head from static lift, friction and delivery pressure, hydraulic and shaft power, IEC standard motor size, and the duty point on the system curve.',
  valueCount: 11, stepCount: 5, hasSide: true,
  inputs: [
    { kind: 'chips', id: 'kind', label: 'Pump type', default: 'centrifugal', options: [{ value: 'centrifugal', label: 'Centrifugal', sub: 'head falls with flow' }, { value: 'pd', label: 'Positive displacement', sub: 'gear / screw' }] },
    { kind: 'number', id: 'Q', label: 'Flow Q', unit: 'm³/h', default: 150, min: 0.01, step: 1, callout: 1 },
    { kind: 'number', id: 'Hs', label: 'Static head Hs', unit: 'm', default: 12, step: 0.5, callout: 2, hint: 'Discharge level − suction level' },
    { kind: 'number', id: 'hf', label: 'Friction head hf', unit: 'm', default: 6, min: 0, step: 0.1, callout: 3, link: { href: '/tools/pressure-drop/', label: 'Get hf from Pressure Drop' } },
    { kind: 'number', id: 'pOut', label: 'Delivery pressure', unit: 'bar', default: 0, min: 0, step: 0.1, callout: 4, hint: 'Pressure needed at the outlet, e.g. hydrant' },
    { kind: 'number', id: 'rho', label: 'Density ρ', unit: 'kg/m³', default: 1025, min: 1, step: 1 },
    { kind: 'number', id: 'margin', label: 'Head margin', unit: '%', default: 10, min: 0, max: 50, step: 1 },
    { kind: 'number', id: 'etaP', label: 'Pump efficiency', unit: '%', default: 72, min: 10, max: 95, step: 1 },
    { kind: 'number', id: 'etaM', label: 'Motor efficiency', unit: '%', default: 92, min: 50, max: 99, step: 1 },
    { kind: 'number', id: 'mm', label: 'Motor margin', unit: '%', default: 10, min: 0, max: 50, step: 1, hint: 'Above shaft power' },
  ],
  compute(v) {
    const Q = num(v.Q), Hs = num(v.Hs) ?? 0, hf = num(v.hf) ?? 0, pOut = num(v.pOut) ?? 0, rho = num(v.rho), mg = num(v.margin) ?? 0;
    const eP = num(v.etaP), eM = num(v.etaM), mm = num(v.mm) ?? 0;
    if (!Q || Q <= 0) return { error: 'Enter a flow greater than 0' };
    if (!rho || rho <= 0) return { error: 'Enter the fluid density' };
    if (!eP || !eM) return { error: 'Enter pump and motor efficiency' };
    const p = pump({ Q, rho, Hs, hf, pOut, margin: mg, etaP: eP / 100, etaM: eM / 100, motorMargin: mm });
    if (p.H <= 0) return { error: 'Total head is zero or negative — check static head and losses' };
    return {
      status: p.motor ? 'info' : 'warn',
      verdict: `${f(Q, 1)} m³/h at ${f(p.H, 1)} m · ${p.motor ? `${p.motor} kW motor` : 'above 500 kW — check'}`,
      detail: `Shaft ${f(p.Pshaft, 2)} kW · hydraulic ${f(p.Phyd, 2)} kW · electrical input ${f(p.Pelec, 2)} kW`,
      hero: { label: 'Total head', value: f(p.H, 1), unit: 'm', sub: '' },
      side: { label: 'IEC motor', value: p.motor ? `${p.motor}` : '—', sub: 'kW' },
      values: [
        { group: 'Head', label: 'Static Hs', value: f(Hs, 2), unit: 'm' },
        { group: 'Head', label: 'Friction hf', value: f(hf, 2), unit: 'm' },
        { group: 'Head', label: 'Delivery p/ρg', value: f(p.Hp, 2), unit: 'm' },
        { group: 'Head', label: 'Net head', value: f(p.Hnet, 2), unit: 'm' },
        { group: 'Head', label: 'With margin', value: f(p.H, 2), unit: 'm' },
        { group: 'Head', label: 'Discharge pressure', value: f(p.H * rho * G / 1e5, 2), unit: 'bar' },
        { group: 'Power', label: 'Hydraulic', value: f(p.Phyd, 2), unit: 'kW' },
        { group: 'Power', label: 'Shaft', value: f(p.Pshaft, 2), unit: 'kW' },
        { group: 'Power', label: 'Shaft + motor margin', value: f(p.Pmotor, 2), unit: 'kW' },
        { group: 'Power', label: 'Electrical input', value: f(p.Pelec, 2), unit: 'kW' },
        { group: 'Power', label: 'Motor loading', value: p.motor ? f((p.Pshaft / p.motor) * 100, 0) : '—', unit: '%' },
      ],
      steps: [
        { expr: `p/ρg = ${f(pOut, 2)}·10⁵ / (${f(rho, 0)}·9.81)`, result: `${f(p.Hp, 2)} m` },
        { expr: `H = (Hs + hf + p/ρg)·(1 + margin) = (${f(Hs, 2)} + ${f(hf, 2)} + ${f(p.Hp, 2)})·${f(1 + mg / 100, 2)}`, result: `${f(p.H, 2)} m` },
        { expr: `P_hyd = ρ·g·Q·H = ${f(rho, 0)}·9.81·${f(Q / 3600, 4)}·${f(p.H, 2)}`, result: `${f(p.Phyd, 2)} kW` },
        { expr: `P_shaft = P_hyd / η_p = ${f(p.Phyd, 2)} / ${f(eP / 100, 2)}`, result: `${f(p.Pshaft, 2)} kW` },
        { expr: `motor ≥ P_shaft·(1 + ${f(mm, 0)} %) = ${f(p.Pmotor, 2)} → next IEC size`, result: p.motor ? `${p.motor} kW` : '—' },
      ],
      data: { Q, H: p.H, Hs: Hs + p.Hp, kind: v.kind },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 300;
    if (!r) return svg(W, H, 'Pump and system curves', text(W / 2, H / 2, 'Enter the duty', 'cap mid'));
    const d = r.data as { Q: number; H: number; Hs: number; kind: string };
    return pumpChart(W, H, d.Q, d.H, d.Hs, d.kind === 'pd');
  },
  note: 'The pump curve is a typical centrifugal shape through the duty point (shut-off head 1.2 × duty head), for illustration — use the maker\'s curve for selection. Positive-displacement pumps deliver almost constant flow, so their line is drawn vertical.',
  next: [{ href: '/tools/npsh/', label: 'Check NPSH' }, { href: '/tools/water-hammer/', label: 'Surge when the valve shuts' }],
};

/* ================================================================== */
/* 4. NPSH                                                              */
/* ================================================================== */
export const npshSpec: CalculatorSpec = {
  key: 'npsh', base: 'tools', title: 'NPSH Available', section: T,
  summary: 'Net positive suction head available vs the pump\'s NPSHr with margin',
  description: 'NPSH available calculator for shipboard pumps: tank surface pressure, flooded suction or suction lift, suction losses and vapour pressure, checked against NPSH required with a margin.',
  valueCount: 9, stepCount: 4, hasSide: true, hasMeter: true,
  inputs: [
    { kind: 'number', id: 'ps', label: 'Pressure on liquid surface', unit: 'kPa abs', default: 101.3, min: 0, step: 0.1, callout: 1, hint: 'Open / vented tank 101.3 · sea chest at draft: add ρgh' },
    { kind: 'number', id: 'zs', label: 'Liquid level above pump', unit: 'm', default: 2, step: 0.1, callout: 2, hint: 'Negative for a suction lift' },
    { kind: 'number', id: 'hfs', label: 'Suction line losses', unit: 'm', default: 0.6, min: 0, step: 0.05, callout: 3 },
    { kind: 'chips', id: 'liq', label: 'Liquid', default: 'water', options: [{ value: 'water', label: 'Water / sea water', sub: 'vapour pressure from temperature' }, { value: 'oil', label: 'Oil', sub: 'negligible vapour pressure' }] },
    { kind: 'number', id: 'T', label: 'Liquid temperature', unit: '°C', default: 32, min: 1, max: 99, step: 1, callout: 4, showIf: { id: 'liq', in: ['water'] } },
    { kind: 'number', id: 'rho', label: 'Density ρ', unit: 'kg/m³', default: 1025, min: 1, step: 1 },
    { kind: 'number', id: 'npshr', label: 'NPSH required (pump)', unit: 'm', default: 3.5, min: 0, step: 0.1, callout: 5 },
    { kind: 'number', id: 'margin', label: 'Safety margin', unit: 'm', default: 1.0, min: 0, step: 0.1 },
  ],
  compute(v) {
    const ps = num(v.ps), zs = num(v.zs) ?? 0, hfs = num(v.hfs) ?? 0, rho = num(v.rho), npshr = num(v.npshr), mg = num(v.margin) ?? 0, Tc = num(v.T) ?? 20;
    if (ps === null || ps < 0) return { error: 'Enter the surface pressure' };
    if (!rho || rho <= 0) return { error: 'Enter the density' };
    if (npshr === null || npshr < 0) return { error: 'Enter the pump\'s NPSHr' };
    const pv = v.liq === 'oil' ? 0.05 : waterVapour(Tc);
    const n = npsh({ pSurfAbs: ps, zs, hfs, pv, rho, npshr, margin: mg });
    const status: Status = n.ok ? 'pass' : n.npsha >= npshr ? 'warn' : 'fail';
    return {
      status,
      verdict: n.ok ? `NPSHa ${f(n.npsha, 2)} m covers NPSHr + margin` : n.npsha >= npshr ? 'NPSHa is above NPSHr but inside the margin' : 'Cavitation risk: NPSHa is below NPSHr',
      detail: `Spare above NPSHr ${f(n.spare, 2)} m · needed ${f(n.need, 2)} m`,
      hero: { label: 'NPSH available', value: f(n.npsha, 2), unit: 'm', sub: '' },
      side: { label: 'Spare', value: f(n.spare, 2), sub: 'm above NPSHr' },
      meter: { label: 'NPSHr + margin vs available', ratio: n.npsha > 0 ? n.need / n.npsha : 2, text: `${f(n.need, 1)} of ${f(n.npsha, 1)} m`, warnAt: 0.85 },
      values: [
        { group: 'Heads', label: 'Surface pressure head', value: f(n.hp, 2), unit: 'm' },
        { group: 'Heads', label: 'Static level', value: f(zs, 2), unit: 'm' },
        { group: 'Heads', label: 'Suction losses', value: f(-hfs, 2), unit: 'm' },
        { group: 'Heads', label: 'Vapour pressure head', value: f(-n.hv, 2), unit: 'm' },
        { group: 'Heads', label: 'NPSHa', value: f(n.npsha, 2), unit: 'm' },
        { group: 'Check', label: 'Vapour pressure', value: f(pv, 2), unit: 'kPa' },
        { group: 'Check', label: 'NPSHr', value: f(npshr, 2), unit: 'm' },
        { group: 'Check', label: 'Required (r + margin)', value: f(n.need, 2), unit: 'm' },
        { group: 'Check', label: 'Ratio NPSHa / NPSHr', value: npshr > 0 ? f(n.npsha / npshr, 2) : '—', unit: '' },
      ],
      steps: [
        { expr: `p_s/ρg = ${f(ps, 1)}·10³ / (${f(rho, 0)}·9.81)`, result: `${f(n.hp, 2)} m` },
        { expr: v.liq === 'oil' ? 'p_v ≈ 0 for oil' : `p_v at ${f(Tc, 0)} °C (Antoine) → p_v/ρg`, result: `${f(n.hv, 2)} m` },
        { expr: `NPSHa = p_s/ρg + z_s − h_fs − p_v/ρg = ${f(n.hp, 2)} + ${f(zs, 2)} − ${f(hfs, 2)} − ${f(n.hv, 2)}`, result: `${f(n.npsha, 2)} m` },
        { expr: `check NPSHa ≥ NPSHr + margin = ${f(npshr, 2)} + ${f(mg, 2)}`, result: n.ok ? 'OK' : 'not met' },
      ],
      data: { hp: n.hp, zs, hfs, hv: n.hv, a: n.npsha, need: n.need, npshr },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 300;
    if (!r) return svg(W, H, 'NPSH', text(W / 2, H / 2, 'Enter the suction data', 'cap mid'));
    const d = r.data as { hp: number; zs: number; hfs: number; hv: number; a: number; need: number; npshr: number };
    // left: tank and pump elevation
    const pumpY = 200, scale = 14, tankTop = 60;
    const lvl = pumpY - Math.max(-6, Math.min(8, d.zs)) * scale;
    let b = `<rect x="40" y="${tankTop}" width="150" height="${pumpY + 70 - tankTop}" class="body"/>`;
    b += `<rect x="41" y="${Math.max(tankTop + 1, lvl)}" width="148" height="${pumpY + 69 - Math.max(tankTop + 1, lvl)}" class="fluid"/>`;
    b += ln(40, lvl, 190, lvl, 'line') + poly([[115, lvl], [109, lvl - 9], [121, lvl - 9]], 'k2') + tag(1, 115, tankTop - 14);
    b += path(`M190 ${pumpY + 50} H250 V${pumpY} H300`, 'pipe-line') + circle(320, pumpY, 20, 'pump') + poly([[310, pumpY - 10], [334, pumpY], [310, pumpY + 10]], 'pumptri');
    b += ln(372, pumpY, 372, lvl, 'dim') + ln(190, lvl, 380, lvl, 'soft') + text(378, (pumpY + lvl) / 2 + 4, `z_s ${f(d.zs, 1)} m`, 'mono') + tag(2, 358, (pumpY + lvl) / 2);
    b += ln(205, pumpY, 345, pumpY, 'axis') + text(320, pumpY + 38, 'pump centreline', 'cap mid') + tag(3, 222, pumpY + 38);
    // right: stacked bar of head components
    const a: Axes = { x0: 450, y0: 40, w: 180, h: 200, xmax: 1, ymax: nice(Math.max(d.hp + Math.max(d.zs, 0), d.need) * 1.1) };
    const yb = (val: number) => sy(a, val);
    let s = '';
    for (let i = 0; i <= 5; i++) { const val = (a.ymax * i) / 5; s += ln(a.x0, yb(val), a.x0 + a.w, yb(val), 'grid') + text(a.x0 - 6, yb(val) + 4, f(val, 0), 'cap end'); }
    const bar = (x: number, w: number, from: number, to: number, cls: string, lab: string) =>
      `<rect x="${x}" y="${Math.min(yb(from), yb(to)).toFixed(1)}" width="${w}" height="${Math.abs(yb(from) - yb(to)).toFixed(1)}" class="${cls}"/>` + text(x + w / 2, Math.min(yb(from), yb(to)) - 4, lab, 'legend mid');
    s += bar(a.x0 + 15, 70, 0, Math.max(0, d.a), r.status === 'fail' ? 'barbad' : 'bargood', `NPSHa ${f(d.a, 1)}`);
    s += bar(a.x0 + 105, 70, 0, d.npshr, 'barref', `NPSHr ${f(d.npshr, 1)}`);
    s += ln(a.x0 + 100, yb(d.need), a.x0 + 185, yb(d.need), 'k5 stroke-only dash') + text(a.x0 + a.w + 4, yb(d.need) + 4, '+ margin', 'legend');
    s += tag(5, a.x0 + 140, a.y0 + a.h + 16) + text(a.x0, a.y0 - 10, 'head, m', 'cap');
    return svg(W, H, 'Suction elevation and NPSH available vs required', b + s);
  },
  note: 'Water vapour pressure from the Antoine equation (1–100 °C); sea water is within a few per cent. For a sea chest, the surface pressure is atmospheric plus the sea head above the pump at the lightest draft.',
  next: [{ href: '/tools/pump-power/', label: 'Pump head and power' }],
};

/* ================================================================== */
/* 5. Wall thickness — ASME B31.3                                       */
/* ================================================================== */
export const wallSpec: CalculatorSpec = {
  key: 'wall-thickness', base: 'tools', title: 'Wall Thickness', section: T,
  summary: 'ASME B31.3 pressure design thickness · allowances · which schedule is enough · MAWP',
  description: 'Pipe wall thickness calculator to ASME B31.3 304.1.2: pressure design thickness, corrosion and mill tolerance, the lightest adequate ASME B36.10M schedule and the maximum allowable pressure of each schedule.',
  valueCount: 12, stepCount: 4, hasSide: true, hasMeter: true,
  inputs: [
    { kind: 'number', id: 'P', label: 'Design pressure P', unit: 'bar', default: 16, min: 0.1, step: 0.5, callout: 1 },
    dnInput(100, 2),
    { kind: 'number', id: 'S', label: 'Allowable stress S', unit: 'MPa', default: 138, min: 10, step: 1, callout: 3, hint: 'A106 Gr. B ≈ 138 at moderate temperature — check the code table' },
    { kind: 'select', id: 'E', label: 'Joint quality factor E', default: '1', options: [{ value: '1', label: 'Seamless — 1.00' }, { value: '0.85', label: 'ERW — 0.85' }, { value: '0.6', label: 'Furnace butt weld — 0.60' }] },
    { kind: 'number', id: 'c', label: 'Corrosion allowance c', unit: 'mm', default: 1.5, min: 0, step: 0.1, callout: 4, hint: 'Sea water often 2–3 mm' },
    { kind: 'number', id: 'mill', label: 'Mill under-tolerance', unit: '%', default: 12.5, min: 0, max: 30, step: 0.5 },
    { kind: 'number', id: 'Y', label: 'Coefficient Y', unit: '', default: 0.4, min: 0, max: 0.7, step: 0.1, hint: '0.4 for ferritic steel below 482 °C' },
  ],
  compute(v) {
    const P = num(v.P), S = num(v.S), c = num(v.c) ?? 0, mill = num(v.mill) ?? 12.5, Y = num(v.Y) ?? 0.4, E = Number(v.E) || 1;
    const p = PIPES.find((x) => x.dn === Number(v.dn));
    if (!P || P <= 0) return { error: 'Enter the design pressure' };
    if (!S || S <= 0) return { error: 'Enter the allowable stress' };
    if (!p) return { error: 'Choose a pipe size' };
    const w = wallB313({ P, od: p.od, S, E, W: 1, Y, c, mill });
    const ok = SCHEDULES.find((s) => p.wall[s] >= w.tNom) ?? null;
    const mawp = SCHEDULES.map((s) => mawpB313({ od: p.od, S, E, W: 1, Y, c, mill, wall: p.wall[s] }));
    const status: Status = !w.thinOk ? 'warn' : ok ? 'pass' : 'fail';
    const ratio = ok ? w.tNom / p.wall[ok] : w.tNom / p.wall['SCH 160'];
    return {
      status,
      verdict: ok ? `${ok} (${f(p.wall[ok], 2)} mm) is enough for DN${p.dn} at ${f(P, 1)} bar` : `No schedule up to SCH 160 is enough — ${f(w.tNom, 2)} mm needed`,
      detail: `Minimum nominal wall ${f(w.tNom, 2)} mm · pressure design t = ${f(w.t, 2)} mm${w.thinOk ? '' : ' · t ≥ D/6: thick-wall rules apply'}`,
      hero: { label: 'Minimum nominal wall', value: f(w.tNom, 2), unit: 'mm', sub: '' },
      side: { label: 'Lightest schedule', value: ok ?? '—', sub: ok ? `${f(p.wall[ok], 2)} mm` : 'none' },
      meter: { label: 'Required vs chosen wall', ratio, text: `${f(w.tNom, 2)} of ${f(ok ? p.wall[ok] : p.wall['SCH 160'], 2)} mm`, warnAt: 0.9 },
      values: [
        { group: 'Thickness', label: 'Outside Ø D', value: f(p.od, 1), unit: 'mm' },
        { group: 'Thickness', label: 'Pressure design t', value: f(w.t, 3), unit: 'mm' },
        { group: 'Thickness', label: '+ allowance t_m', value: f(w.tm, 3), unit: 'mm' },
        { group: 'Thickness', label: 'Nominal (mill tol.)', value: f(w.tNom, 3), unit: 'mm' },
        ...SCHEDULES.map((s) => ({ group: 'Schedule walls', label: s, value: f(p.wall[s], 2), unit: 'mm' })),
        ...SCHEDULES.map((s, i) => ({ group: 'Maximum allowable pressure', label: s, value: f(mawp[i], 1), unit: 'bar' })),
        { group: 'Maximum allowable pressure', label: 'Hydrotest 1.5 × P', value: f(1.5 * P, 1), unit: 'bar' },
        { group: 'Maximum allowable pressure', label: 'D/t ratio', value: f(p.od / w.tNom, 1), unit: '' },
      ],
      steps: [
        { expr: `t = P·D / (2·(S·E·W + P·Y)) = ${f(P / 10, 2)}·${f(p.od, 1)} / (2·(${f(S, 0)}·${E} + ${f(P / 10, 2)}·${Y}))`, result: `${f(w.t, 3)} mm` },
        { expr: `t_m = t + c = ${f(w.t, 3)} + ${f(c, 2)}`, result: `${f(w.tm, 3)} mm` },
        { expr: `t_nom = t_m / (1 − ${f(mill, 1)} %)`, result: `${f(w.tNom, 3)} mm` },
        { expr: `lightest schedule with wall ≥ t_nom`, result: ok ?? 'none' },
      ],
      data: { od: p.od, t: w.t, tm: w.tm, tn: w.tNom, walls: SCHEDULES.map((s) => p.wall[s]), ok },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 280;
    if (!r) return svg(W, H, 'Wall build-up', text(W / 2, H / 2, 'Enter pressure and size', 'cap mid'));
    const d = r.data as { od: number; t: number; tm: number; tn: number; walls: number[]; ok: string | null };
    const max = Math.max(d.walls[2], d.tn) * 1.1, x0 = 90, wpx = 500, sc = wpx / max, y = 52, h = 34;
    let b = text(x0, 24, 'Required nominal wall vs schedule walls, mm', 'cap');
    const seg = (a: number, bb: number, cls: string) => `<rect x="${(x0 + a * sc).toFixed(1)}" y="${y}" width="${Math.max(1, (bb - a) * sc).toFixed(1)}" height="${h}" class="${cls}"/>`;
    b += seg(0, d.t, 'bargood') + seg(d.t, d.tm, 'barref') + seg(d.tm, d.tn, 'barwarn');
    b += text(x0 - 8, y + h / 2 + 4, 'needed', 'legend end');
    b += text(x0 + d.tn * sc + 10, y + 14, `${f(d.tn, 2)} mm nominal`, 'mono');
    b += text(x0 + d.tn * sc + 10, y + 29, `t ${f(d.t, 2)} + c ${f(d.tm - d.t, 2)} + mill ${f(d.tn - d.tm, 2)}`, 'legend');
    b += tag(1, x0 - 70, y + h / 2) + tag(4, x0 + d.tm * sc - 4, y - 10);
    SCHEDULES.forEach((s, i) => {
      const yy = y + 58 + i * 40, wall = d.walls[i], good = wall >= d.tn;
      b += `<rect x="${x0}" y="${yy}" width="${(wall * sc).toFixed(1)}" height="24" rx="3" class="${good ? (s === d.ok ? 'barsel' : 'barok') : 'barbad'}"/>`;
      b += text(x0 - 8, yy + 16, s, 'legend end') + text(x0 + wall * sc + 8, yy + 16, `${f(wall, 2)} mm${s === d.ok ? '  ← lightest adequate' : good ? '' : '  too thin'}`, 'mono');
    });
    b += ln(x0 + d.tn * sc, y - 4, x0 + d.tn * sc, y + 58 + 3 * 40 - 12, 'k2 stroke-only dash');
    b += tag(2, x0 - 70, y + 58 + 40 + 12);
    return svg(W, H, 'Required wall thickness against schedule walls', b);
  },
  note: 'ASME B31.3 straight pipe under internal pressure (304.1.2), valid while t < D/6. S, E and Y depend on material and temperature — take them from the code tables. Classification rules also set minimum wall thicknesses for many shipboard systems regardless of pressure; check those separately.',
  next: [{ href: '/tools/thermal-expansion/', label: 'Thermal expansion' }],
};

/* ================================================================== */
/* 6. Thermal expansion                                                 */
/* ================================================================== */
export const expansionSpec: CalculatorSpec = {
  key: 'thermal-expansion', base: 'tools', title: 'Thermal Expansion', section: T,
  summary: 'Growth between anchors · force if fully restrained · L-bend leg to absorb it',
  description: 'Pipe thermal expansion calculator: growth between anchors, axial stress and anchor force if fully restrained, and the leg length of an L-bend or loop that absorbs the movement (guided cantilever).',
  valueCount: 9, stepCount: 4, hasSide: true,
  inputs: [
    { kind: 'number', id: 'L', label: 'Length between anchors', unit: 'm', default: 30, min: 0.1, step: 1, callout: 1 },
    { kind: 'number', id: 'T1', label: 'Installation temperature', unit: '°C', default: 20, step: 1, callout: 2 },
    { kind: 'number', id: 'T2', label: 'Operating temperature', unit: '°C', default: 90, step: 1, callout: 3 },
    materialInput('cs'), dnInput(100, 4), schInput('SCH 40'),
    { kind: 'number', id: 'Sa', label: 'Allowable displacement stress', unit: 'MPa', default: 150, min: 10, step: 5, hint: 'Conservative for carbon steel; code S_A for a full check' },
  ],
  compute(v) {
    const L = num(v.L), T1 = num(v.T1), T2 = num(v.T2), Sa = num(v.Sa), m = materialOf(v), p = pipeOfInput(v);
    if (!L || L <= 0) return { error: 'Enter the length between anchors' };
    if (T1 === null || T2 === null) return { error: 'Enter both temperatures' };
    if (!Sa || Sa <= 0) return { error: 'Enter the allowable stress' };
    if (!p) return { error: 'Choose a pipe size' };
    const dT = T2 - T1, e = expansion({ L, dT, alpha: m.alpha, E: m.E, od: p.od, wall: p.wall, Sa });
    return {
      status: 'info',
      verdict: `${f(Math.abs(e.dL), 1)} mm ${dT >= 0 ? 'growth' : 'contraction'} over ${f(L, 1)} m`,
      detail: `Fully restrained: ${f(e.sigma, 0)} MPa, ${f(e.F, 1)} kN on each anchor · L-bend leg ≥ ${f(e.leg / 1000, 2)} m`,
      hero: { label: 'Movement ΔL', value: f(Math.abs(e.dL), 1), unit: 'mm', sub: '' },
      side: { label: 'L-bend leg', value: f(e.leg / 1000, 2), sub: 'm minimum' },
      values: [
        { group: 'Movement', label: 'ΔT', value: f(dT, 0), unit: 'K' },
        { group: 'Movement', label: 'Expansion coeff. α', value: f(m.alpha, 1), unit: '×10⁻⁶/K' },
        { group: 'Movement', label: 'ΔL', value: f(e.dL, 2), unit: 'mm' },
        { group: 'Movement', label: 'Per 10 m', value: f((e.dL / L) * 10, 2), unit: 'mm' },
        { group: 'If fully restrained', label: 'Axial stress', value: f(e.sigma, 1), unit: 'MPa' },
        { group: 'If fully restrained', label: 'Metal area', value: f(e.A, 0), unit: 'mm²' },
        { group: 'If fully restrained', label: 'Anchor force', value: f(e.F, 1), unit: 'kN' },
        { group: 'Flexibility', label: 'Modulus E', value: f(m.E, 0), unit: 'GPa' },
        { group: 'Flexibility', label: 'L-bend leg', value: f(e.leg, 0), unit: 'mm' },
      ],
      steps: [
        { expr: `ΔL = α·L·ΔT = ${m.alpha}e-6·${f(L * 1000, 0)}·${f(dT, 0)}`, result: `${f(e.dL, 2)} mm` },
        { expr: `σ = E·α·ΔT = ${f(m.E * 1000, 0)}·${m.alpha}e-6·${f(Math.abs(dT), 0)}`, result: `${f(e.sigma, 1)} MPa` },
        { expr: `F = σ·A = ${f(e.sigma, 1)}·${f(e.A, 0)}`, result: `${f(e.F, 1)} kN` },
        { expr: `L_leg = √(3·E·D·ΔL / S_a) = √(3·${f(m.E * 1000, 0)}·${f(p.od, 1)}·${f(Math.abs(e.dL), 2)} / ${f(Sa, 0)})`, result: `${f(e.leg, 0)} mm` },
      ],
      data: { dL: e.dL, leg: e.leg, L },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 280;
    if (!r) return svg(W, H, 'Thermal expansion', text(W / 2, H / 2, 'Enter the data', 'cap mid'));
    const d = r.data as { dL: number; leg: number; L: number };
    const x0 = 60, x1 = 470, y = 170, grow = Math.max(-30, Math.min(60, d.dL / 4));
    let b = `<rect x="${x0 - 22}" y="${y - 28}" width="22" height="56" class="anchor"/>` + text(x0 - 11, y + 46, 'anchor', 'cap mid');
    b += `<rect x="${x0}" y="${y - 9}" width="${x1 - x0}" height="18" class="body"/>`;
    b += `<rect x="${x1}" y="${y - 9}" width="${Math.max(0, grow)}" height="18" class="hot"/>`;
    // L-bend leg up
    const legPx = Math.min(120, Math.max(40, d.leg / 30));
    b += `<rect x="${x1 + grow}" y="${y - 9 - legPx}" width="18" height="${legPx + 18}" class="body"/>`;
    b += `<rect x="${x1 + grow}" y="${y - 27 - legPx}" width="120" height="18" class="body"/>` + `<rect x="${x1 + grow + 120}" y="${y - 50 - legPx}" width="22" height="64" class="anchor"/>`;
    b += dim(x0, y + 30, x1, y + 30, `L = ${f(d.L, 1)} m`, 12) + tag(1, (x0 + x1) / 2, y + 62);
    b += arrow(x1 - 40, y - 24, x1 + Math.max(grow, 18), y - 24, 3) + text(x1 - 46, y - 20, `ΔL ${f(d.dL, 1)} mm`, 'mono end');
    b += dim(x1 + grow + 40, y + 9, x1 + grow + 40, y - 9 - legPx, `leg ${f(d.leg / 1000, 2)} m`, -12);
    b += tag(2, x0 + 30, y - 30) + tag(3, x1 - 40, y - 44);
    return svg(W, H, 'Pipe between anchors growing into an L-bend', b);
  },
  note: 'Typical expansion coefficients and moduli at room temperature; the leg length uses the guided-cantilever approximation. A full flexibility analysis (ASME B31.3 Ch. II Part 5) is needed for hot, large or critical lines.',
};

/* ================================================================== */
/* 7. Water hammer                                                      */
/* ================================================================== */
export const hammerSpec: CalculatorSpec = {
  key: 'water-hammer', base: 'tools', title: 'Water Hammer', section: T,
  summary: 'Wave speed (Korteweg) · Joukowsky surge · slow-closure reduction · peak vs design pressure',
  description: 'Water hammer calculator for ship piping: pressure wave speed including pipe elasticity, Joukowsky surge for fast valve closure, the reduced surge for slow closure, and the peak pressure against the design pressure.',
  valueCount: 10, stepCount: 4, hasSide: true, hasMeter: true,
  inputs: [
    { kind: 'number', id: 'Q', label: 'Flow Q', unit: 'm³/h', default: 150, min: 0.01, step: 1, callout: 1 },
    dnInput(150, 2), schInput('SCH 40'),
    { kind: 'number', id: 'L', label: 'Pipe length to the valve', unit: 'm', default: 120, min: 1, step: 1, callout: 3 },
    { kind: 'number', id: 'tc', label: 'Valve closing time', unit: 's', default: 1, min: 0.001, step: 0.1, callout: 4 },
    { kind: 'number', id: 'pOp', label: 'Operating pressure', unit: 'bar', default: 6, min: 0, step: 0.5, callout: 5 },
    { kind: 'number', id: 'pD', label: 'Design pressure', unit: 'bar', default: 16, min: 0.1, step: 0.5, callout: 6 },
    { kind: 'select', id: 'fluid', label: 'Fluid', default: 'sw', options: Object.values(FLUIDS).map((x) => ({ value: x.key, label: x.name, sub: `K ${x.K} GPa` })) },
    materialInput('cs'),
  ],
  compute(v) {
    const Q = num(v.Q), L = num(v.L), tc = num(v.tc), pOp = num(v.pOp) ?? 0, pD = num(v.pD), p = pipeOfInput(v), m = materialOf(v);
    const fl = FLUIDS[(String(v.fluid) in FLUIDS ? String(v.fluid) : 'sw') as keyof typeof FLUIDS];
    if (!Q || Q <= 0) return { error: 'Enter a flow greater than 0' };
    if (!L || L <= 0) return { error: 'Enter the pipe length' };
    if (!tc || tc <= 0) return { error: 'Enter the closing time' };
    if (!pD) return { error: 'Enter the design pressure' };
    if (!p) return { error: 'Choose a pipe size' };
    const vel = velocity(Q, p.id), h = hammer({ L, v: vel, rho: fl.rho, K: fl.K, id: p.id, wall: p.wall, E: m.E, tc, pOp });
    const ratio = h.pMax / pD, status: Status = ratio <= 1 ? (ratio < 0.85 ? 'pass' : 'warn') : 'fail';
    const tSafe = (2 * L / h.a) * (h.dpJ / Math.max(1e-6, pD - pOp));
    return {
      status,
      verdict: ratio <= 1 ? `Peak ${f(h.pMax, 1)} bar stays inside the ${f(pD, 1)} bar design` : `Peak ${f(h.pMax, 1)} bar exceeds the ${f(pD, 1)} bar design pressure`,
      detail: `${h.fast ? 'Fast closure (t ≤ 2L/a): full Joukowsky surge' : 'Slow closure: surge reduced by 2L/(a·t)'} · close slower than ${f(tSafe, 2)} s to stay within design`,
      hero: { label: 'Pressure surge Δp', value: f(h.dp, 2), unit: 'bar', sub: '' },
      side: { label: 'Peak pressure', value: f(h.pMax, 1), sub: `bar · design ${f(pD, 1)}` },
      meter: { label: 'Peak vs design pressure', ratio, text: `${f(h.pMax, 1)} of ${f(pD, 1)} bar`, warnAt: 0.85 },
      values: [
        { group: 'Wave', label: 'Velocity before closing', value: f(vel, 2), unit: 'm/s' },
        { group: 'Wave', label: 'Wave speed a', value: f(h.a, 0), unit: 'm/s' },
        { group: 'Wave', label: 'Rigid-pipe speed', value: f(h.a0, 0), unit: 'm/s' },
        { group: 'Wave', label: 'Reflection time 2L/a', value: f(h.tcrit, 3), unit: 's' },
        { group: 'Surge', label: 'Joukowsky ρ·a·Δv', value: f(h.dpJ, 2), unit: 'bar' },
        { group: 'Surge', label: 'Surge at this closing time', value: f(h.dp, 2), unit: 'bar' },
        { group: 'Surge', label: 'Peak pressure', value: f(h.pMax, 2), unit: 'bar' },
        { group: 'Surge', label: 'Safe closing time ≥', value: f(tSafe, 2), unit: 's' },
        { group: 'Pipe', label: 'Bore / wall', value: `${f(p.id, 1)} / ${f(p.wall, 2)}`, unit: 'mm' },
        { group: 'Pipe', label: 'Fluid bulk modulus', value: f(fl.K, 2), unit: 'GPa' },
      ],
      steps: [
        { expr: `a = √((K/ρ) / (1 + K·D/(E·e))) = √((${fl.K}e9/${fl.rho}) / (1 + ${fl.K}·${f(p.id, 1)}/(${m.E}·${f(p.wall, 2)})))`, result: `${f(h.a, 0)} m/s` },
        { expr: `2L/a = 2·${f(L, 0)} / ${f(h.a, 0)}`, result: `${f(h.tcrit, 3)} s` },
        { expr: `Δp_J = ρ·a·v = ${fl.rho}·${f(h.a, 0)}·${f(vel, 2)}`, result: `${f(h.dpJ, 2)} bar` },
        { expr: h.fast ? `t_c ≤ 2L/a → Δp = Δp_J` : `Δp = Δp_J·(2L/a)/t_c = ${f(h.dpJ, 2)}·${f(h.tcrit, 3)}/${f(tc, 2)}`, result: `${f(h.dp, 2)} bar` },
      ],
      data: { pOp, dp: h.dp, pD, period: 2 * h.tcrit, tc },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 280;
    if (!r) return svg(W, H, 'Water hammer', text(W / 2, H / 2, 'Enter the data', 'cap mid'));
    const d = r.data as { pOp: number; dp: number; pD: number; period: number; tc: number };
    const tmax = Math.max(d.period * 3, d.tc * 1.3);
    const a: Axes = { x0: 60, y0: 30, w: 590, h: 190, xmax: nice(tmax), ymax: nice(Math.max(d.pOp + d.dp, d.pD) * 1.15), ymin: 0 };
    let b = axes(a, 'time after closing starts, s', 'pressure at the valve, bar', (x) => f(x, x < 10 ? 1 : 0));
    const pts: [number, number][] = [[0, d.pOp]];
    const ramp = Math.min(d.tc, d.period / 2);
    for (let t = 0, i = 0; t < a.xmax && i < 40; i++) {
      const up = i % 2 === 0, lvl = up ? d.pOp + d.dp : Math.max(0, d.pOp - d.dp);
      pts.push([t + (i === 0 ? ramp : 0), lvl]); t += d.period / 2; pts.push([Math.min(t, a.xmax), lvl]);
    }
    const damp = pts.map(([t, p], i) => [t, d.pOp + (p - d.pOp) * Math.exp(-0.15 * Math.floor(i / 4))] as [number, number]);
    b += `<polyline points="${damp.filter(([t]) => t <= a.xmax).map(([t, p]) => `${sx(a, t).toFixed(1)},${sy(a, p).toFixed(1)}`).join(' ')}" class="curve"/>`;
    b += ln(a.x0, sy(a, d.pD), a.x0 + a.w, sy(a, d.pD), 'k2 stroke-only dash') + text(a.x0 + a.w - 4, sy(a, d.pD) - 6, `design ${f(d.pD, 1)} bar`, 'legend end');
    b += ln(a.x0, sy(a, d.pOp), a.x0 + a.w, sy(a, d.pOp), 'soft') + text(a.x0 + 6, sy(a, d.pOp) + 14, `operating ${f(d.pOp, 1)}`, 'legend');
    b += tag(6, a.x0 + a.w - 120, sy(a, d.pD)) + tag(5, a.x0 + 120, sy(a, d.pOp)) + tag(4, sx(a, ramp), a.y0 + a.h + 2);
    return svg(W, H, 'Pressure trace at the valve after closure', b);
  },
  note: 'Joukowsky surge for closure faster than the reflection time 2L/a; for slower closure the simple Michaud reduction is used, which is approximate. Pump trips, check-valve slam and column separation need a transient analysis.',
};

/* ================================================================== */
/* 8. Compressed air line                                               */
/* ================================================================== */
export const airSpec: CalculatorSpec = {
  key: 'compressed-air', base: 'tools', title: 'Compressed Air Line', section: T,
  summary: 'Isothermal pressure drop · velocity at inlet and outlet · drop as % of supply',
  description: 'Compressed air pipe calculator: isothermal pressure drop for starting, control and service air lines from free-air delivery, line pressure, length and pipe size.',
  valueCount: 10, stepCount: 4, hasSide: true, hasMeter: true,
  inputs: [
    { kind: 'number', id: 'fad', label: 'Free air delivery', unit: 'Nm³/h', default: 180, min: 0.1, step: 1, callout: 1 },
    { kind: 'number', id: 'p1', label: 'Supply pressure', unit: 'bar g', default: 7, min: 0.1, step: 0.5, callout: 2 },
    { kind: 'number', id: 'L', label: 'Length incl. fittings allowance', unit: 'm', default: 80, min: 0.1, step: 1, callout: 3, hint: 'Add ~30–50 % for bends and valves' },
    dnInput(40, 4), schInput('SCH 80'),
    { kind: 'number', id: 'T', label: 'Air temperature', unit: '°C', default: 35, min: -20, max: 150, step: 1 },
    { kind: 'number', id: 'lim', label: 'Allowed drop', unit: '% of supply', default: 5, min: 0.5, max: 30, step: 0.5 },
  ],
  compute(v) {
    const fad = num(v.fad), p1 = num(v.p1), L = num(v.L), Tc = num(v.T) ?? 20, lim = num(v.lim) ?? 5, p = pipeOfInput(v);
    if (!fad || fad <= 0) return { error: 'Enter the free air delivery' };
    if (!p1 || p1 <= 0) return { error: 'Enter the supply pressure' };
    if (!L || L <= 0) return { error: 'Enter the line length' };
    if (!p) return { error: 'Choose a pipe size' };
    const a = airLine({ fad, p1, T: Tc, L, id: p.id, rough: MATERIALS.cs.rough });
    if (a.choked) return { error: 'The line cannot pass this flow — the pressure falls to zero; choose a larger pipe' };
    const ratio = a.dpPct / lim, status: Status = ratio <= 1 ? (a.v1 > 20 ? 'warn' : 'pass') : 'fail';
    return {
      status,
      verdict: ratio <= 1 ? `${f(a.dp, 3)} bar drop (${f(a.dpPct, 1)} %) — within ${f(lim, 1)} %` : `${f(a.dpPct, 1)} % drop — above the ${f(lim, 1)} % limit; go up a size`,
      detail: `Outlet ${f((a.p2 - 101325) / 1e5, 2)} bar g · velocity ${f(a.v1, 1)} → ${f(a.v2, 1)} m/s`,
      hero: { label: 'Pressure drop', value: f(a.dp, 3), unit: 'bar', sub: '' },
      side: { label: 'Drop', value: `${f(a.dpPct, 1)} %`, sub: `limit ${f(lim, 1)} %` },
      meter: { label: 'Drop vs allowed', ratio, text: `${f(a.dpPct, 1)} of ${f(lim, 1)} %`, warnAt: 0.8 },
      values: [
        { group: 'Flow', label: 'Mass flow', value: f(a.mdot * 3600, 1), unit: 'kg/h' },
        { group: 'Flow', label: 'Density at inlet', value: f(a.rho1, 2), unit: 'kg/m³' },
        { group: 'Flow', label: 'Actual flow at inlet', value: f((a.mdot / a.rho1) * 3600, 1), unit: 'm³/h' },
        { group: 'Flow', label: 'Velocity, inlet', value: f(a.v1, 2), unit: 'm/s' },
        { group: 'Flow', label: 'Velocity, outlet', value: f(a.v2, 2), unit: 'm/s' },
        { group: 'Friction', label: 'Reynolds number', value: f(a.Re, 0), unit: '' },
        { group: 'Friction', label: 'Friction factor f', value: f(a.f, 4), unit: '' },
        { group: 'Pressure', label: 'Inlet (abs)', value: f(a.p1 / 1e5, 3), unit: 'bar a' },
        { group: 'Pressure', label: 'Outlet (abs)', value: f(a.p2 / 1e5, 3), unit: 'bar a' },
        { group: 'Pressure', label: 'Bore', value: f(p.id, 1), unit: 'mm' },
      ],
      steps: [
        { expr: `ṁ = FAD·ρ_n = ${f(fad, 1)}/3600·1.293`, result: `${f(a.mdot, 4)} kg/s` },
        { expr: `G = ṁ/A, Re = G·D/μ`, result: `Re ${f(a.Re, 0)}` },
        { expr: `p₁² − p₂² = f·(L/D)·G²·R·T (isothermal)`, result: `p₂ ${f(a.p2 / 1e5, 3)} bar a` },
        { expr: `Δp = p₁ − p₂`, result: `${f(a.dp, 3)} bar` },
      ],
      data: { p1: a.p1, p2: a.p2, L },
    };
  },
  diagram(_v, r) {
    const W = 680, H = 280;
    if (!r) return svg(W, H, 'Compressed air line', text(W / 2, H / 2, 'Enter the data', 'cap mid'));
    const d = r.data as { p1: number; p2: number; L: number };
    const P0 = 101325, g1 = (d.p1 - P0) / 1e5, g2 = (d.p2 - P0) / 1e5;
    const a: Axes = { x0: 150, y0: 40, w: 480, h: 160, xmax: nice(d.L), ymax: nice(g1 * 1.1), ymin: Math.max(0, Math.floor(g2 * 0.9)) };
    let b = axes(a, 'distance from receiver, m', 'line pressure, bar g', (x) => f(x, x < 10 ? 1 : 0));
    b += plot(a, (x) => (Math.sqrt(d.p1 * d.p1 - (d.p1 * d.p1 - d.p2 * d.p2) * (x / d.L)) - P0) / 1e5, 0, d.L, 'curve');
    b += `<rect x="40" y="70" width="70" height="110" rx="35" class="receiver"/>` + text(75, 200, 'receiver', 'cap mid') + tag(2, 75, 58);
    b += path(`M110 130 H${a.x0}`, 'pipe-line') + tag(1, 128, 116) + tag(3, a.x0 + a.w / 2, a.y0 + a.h + 34) + tag(4, a.x0 + a.w - 10, sy(a, g2) + 18);
    b += text(a.x0 + a.w - 4, sy(a, g2) - 8, `${f(g2, 2)} bar g`, 'mono end');
    return svg(W, H, 'Pressure along the compressed air line', b);
  },
  note: 'Isothermal flow with the Colebrook friction factor, kinetic-energy change neglected (fine below about 0.3 Mach). Starting air lines are sized for the short, high flow during an engine start; check the engine maker\'s requirement.',
};

/* ================================================================== */
/* 9. Bilge main (rule)                                                 */
/* ================================================================== */
export const bilgeSpec: CalculatorSpec = {
  key: 'bilge-main', base: 'tools', title: 'Bilge Main & Pump', section: T,
  summary: 'Rule bore of the main bilge line and minimum pump capacity from ship dimensions',
  description: 'Bilge main calculator: main bilge line internal diameter d = 25 + 1.68·√(L(B+D)) and minimum bilge pump capacity Q = 5.75·10⁻³·d², with the matching standard pipe.',
  valueCount: 8, stepCount: 3, hasSide: true,
  inputs: [
    { kind: 'number', id: 'L', label: 'Length L', unit: 'm', default: 120, min: 5, step: 1, callout: 1 },
    { kind: 'number', id: 'B', label: 'Breadth B', unit: 'm', default: 20, min: 1, step: 0.1, callout: 2 },
    { kind: 'number', id: 'D', label: 'Depth D (to bulkhead deck)', unit: 'm', default: 10, min: 1, step: 0.1, callout: 3 },
    schInput('SCH 40'),
  ],
  compute(v) {
    const L = num(v.L), B = num(v.B), D = num(v.D);
    if (!L || !B || !D) return { error: 'Enter length, breadth and depth' };
    const r = bilgeRule(L, B, D), p = selectPipe(r.d, schOf(v));
    if (!p) return { error: 'Bore beyond DN500' };
    return {
      status: 'info',
      verdict: `Main bilge line ≥ ${f(r.d, 0)} mm bore → DN${p.dn} ${p.schedule}`,
      detail: `Each bilge pump at least ${f(r.Q, 1)} m³/h (≈ 2 m/s in the rule bore)`,
      hero: { label: 'Rule bore d', value: f(r.d, 1), unit: 'mm', sub: '' },
      side: { label: 'Pump capacity', value: f(r.Q, 1), sub: 'm³/h minimum' },
      values: [
        { group: 'Rule', label: 'L·(B + D)', value: f(L * (B + D), 0), unit: 'm²' },
        { group: 'Rule', label: 'Bore d', value: f(r.d, 1), unit: 'mm' },
        { group: 'Rule', label: 'Pump capacity Q', value: f(r.Q, 1), unit: 'm³/h' },
        { group: 'Standard pipe', label: 'Size', value: `DN${p.dn}`, unit: p.schedule },
        { group: 'Standard pipe', label: 'Bore', value: f(p.id, 1), unit: 'mm' },
        { group: 'Standard pipe', label: 'OD × wall', value: `${f(p.od, 1)} × ${f(p.wall, 2)}`, unit: 'mm' },
        { group: 'Standard pipe', label: 'Velocity at Q', value: f(velocity(r.Q, p.id), 2), unit: 'm/s' },
        { group: 'Standard pipe', label: 'Pumps', value: '2', unit: 'minimum, independent' },
      ],
      steps: [
        { expr: `d = 25 + 1.68·√(L·(B + D)) = 25 + 1.68·√(${f(L, 1)}·${f(B + D, 1)})`, result: `${f(r.d, 1)} mm` },
        { expr: `Q = 5.75·10⁻³·d²`, result: `${f(r.Q, 1)} m³/h` },
        { expr: `smallest ${p.schedule} bore ≥ d`, result: `DN${p.dn}` },
      ],
      data: { L, B, D, d: r.d },
    };
  },
  diagram(v, r) {
    const W = 680, H = 280;
    if (!r) return svg(W, H, 'Bilge main', text(W / 2, H / 2, 'Enter the dimensions', 'cap mid'));
    const L = num(v.L) ?? 1, B = num(v.B) ?? 1, D = num(v.D) ?? 1;
    // midship section and profile
    const sc = Math.min(160 / B, 150 / D), cx = 150, base = 230;
    let b = poly([[cx - (B * sc) / 2, base - D * sc], [cx + (B * sc) / 2, base - D * sc], [cx + (B * sc) / 2, base - 18], [cx + (B * sc) / 2 - 18, base], [cx - (B * sc) / 2 + 18, base], [cx - (B * sc) / 2, base - 18]], 'body');
    b += dim(cx - (B * sc) / 2, base + 20, cx + (B * sc) / 2, base + 20, `B ${f(B, 1)} m`, 12) + dim(cx + (B * sc) / 2 + 20, base, cx + (B * sc) / 2 + 20, base - D * sc, `D ${f(D, 1)} m`, -10);
    b += tag(2, cx, base + 44) + tag(3, cx + (B * sc) / 2 + 44, base - (D * sc) / 2);
    const x0 = 330, x1 = 650, sL = (x1 - x0);
    b += path(`M${x0} ${base - 70} H${x1 - 30} L${x1} ${base - 110} M${x0} ${base - 70} V${base - 20} Q${x0} ${base} ${x0 + 20} ${base} H${x1 - 60} Q${x1 - 20} ${base} ${x1 - 5} ${base - 60}`, 'line');
    b += path(`M${x0 + 20} ${base - 12} H${x1 - 70}`, 'pipe-line bilge') + text((x0 + x1) / 2, base - 20, `bilge main ≥ ${f((r.data as { d: number }).d, 0)} mm`, 'mono mid');
    for (let i = 0; i < 5; i++) b += circle(x0 + 40 + i * (sL - 120) / 4, base - 12, 5, 'pump');
    b += dim(x0, base + 20, x1, base + 20, `L ${f(L, 0)} m`, 12) + tag(1, (x0 + x1) / 2, base + 44);
    return svg(W, H, 'Ship section and bilge main', b);
  },
  note: 'Formula of SOLAS II-1 and the classification rules for the main bilge line of cargo ships (L, B, D as defined there). Branch suctions, passenger ships and special ship types have their own rules — confirm with the class society.',
  next: [{ href: '/systems/bilge/', label: 'Bilge system designer' }],
};


/* ================================================================== */
/* 10. Piping class (IACS UR P2)                                        */
/* ================================================================== */
export const classSpec: CalculatorSpec = {
  key: 'pipe-class', base: 'tools', title: 'Piping Class', section: T,
  summary: 'Medium, design pressure and temperature → Class I, II or III to IACS UR P2, with test pressure and NDT',
  description: 'Marine piping class calculator to IACS UR P2 Table 1: Class I, II or III from the medium, design pressure and design temperature, with the hydrostatic test pressure, radiography extent, joint and material notes.',
  valueCount: 7, stepCount: 6, hasSide: true,
  inputs: [
    { kind: 'select', id: 'medium', label: 'Medium', default: 'other', callout: 1, options: MEDIA.map((m) => ({ value: m.key, label: m.label, sub: m.sub })), hint: 'Water, sea water and air are "other media"' },
    { kind: 'number', id: 'P', label: 'Design pressure P', unit: 'bar', default: 10, min: 0, step: 0.5, callout: 2, hint: 'Gauge; at least the highest relief valve setting' },
    { kind: 'number', id: 'T', label: 'Design temperature T', unit: '°C', default: 40, min: -60, step: 5, callout: 3 },
    { kind: 'check', id: 'safe', label: 'Special safeguards fitted (e.g. double-wall, leak detection)', default: false, showIf: { id: 'medium', in: ['hazardous', 'toxic'] } },
  ],
  compute(v) {
    const P = num(v.P), Tt = num(v.T), medium = String(v.medium) as Medium;
    if (P == null || P < 0) return { error: 'Enter the design pressure (0 or more)' };
    if (Tt == null) return { error: 'Enter the design temperature' };
    const safe = medium === 'hazardous' ? !!v.safe : false;
    const r = classify(medium, P, Tt, safe), m = MEDIA.find((x) => x.key === medium)!;
    const L = r.limits;
    return {
      status: 'info',
      verdict: `Class ${r.cls} piping`,
      detail: r.why,
      hero: { label: 'Piping class', value: r.cls, unit: '', sub: m.label },
      side: { label: 'Shop hydro test', value: r.testBar != null ? f(r.testBar, 1) : '—', sub: r.testBar != null ? 'bar = 1.5 × P' : 'not required by P2.8.1' },
      values: [
        { group: 'Limits for this medium', label: 'Class I above', value: L ? `${L.p1} / ${L.t1}` : '—', unit: L ? 'bar / °C · either' : 'set by medium' },
        { group: 'Limits for this medium', label: 'Class III up to', value: L ? `${L.p3} / ${L.t3}` : '—', unit: L ? 'bar / °C · both' : 'set by medium' },
        { group: 'What the class sets', label: 'Hydrostatic test', value: r.testBar != null ? f(r.testBar, 1) : '—', unit: r.testBar != null ? 'bar' : '' },
        { group: 'What the class sets', label: 'Radiography', value: r.cls === 'I' ? '100 %' : r.cls === 'II' ? '≥ 10 %' : 'none', unit: r.cls === 'I' ? 'OD > 75 mm' : r.cls === 'II' ? 'random, OD > 100 mm' : '' },
        { group: 'What the class sets', label: 'Pipe', value: r.cls === 'III' ? 'any' : 'seamless', unit: r.cls === 'III' ? 'to society rules' : 'or equivalent' },
        { group: 'Design point', label: 'P', value: f(P, 1), unit: 'bar' },
        { group: 'Design point', label: 'T', value: f(Tt, 0), unit: '°C' },
      ],
      steps: [
        { expr: L ? `Class I if P > ${L.p1} bar or T > ${L.t1} °C` : 'Class set by the medium, not by P and T', result: r.cls === 'I' ? 'yes' : L ? 'no' : `Class ${r.cls}` },
        { expr: L ? `Class III if P ≤ ${L.p3} bar and T ≤ ${L.t3} °C` : r.why, result: L ? (r.cls === 'III' ? 'yes' : 'no') : '' },
        { expr: r.testWhy, result: r.testBar != null ? `${f(r.testBar, 1)} bar` : '—' },
        { expr: r.radiography, result: '' },
        { expr: r.joints, result: '' },
        { expr: r.material, result: '' },
      ],
      data: { cls: r.cls, P, T: Tt, medium, radiography: r.radiography, joints: r.joints, material: r.material },
    };
  },
  diagram(v, r) {
    const W = 680, H = 300;
    const medium = String(v.medium) as Medium, L = MEDIA.find((x) => x.key === medium)?.limits;
    if (!r) return svg(W, H, 'Piping class chart', text(W / 2, H / 2, 'Enter pressure and temperature', 'cap mid'));
    const d = r.data as { cls: string; P: number; T: number };
    if (!L) {
      let b = text(W / 2, 110, `Class ${d.cls}`, 'mid big') + text(W / 2, 140, 'For this medium the class does not depend on pressure and temperature.', 'cap mid');
      return svg(W, H, `Class ${d.cls}`, b);
    }
    const pmax = nice(Math.max(L.p1 * 1.5, d.P * 1.15)), tmax = nice(Math.max(L.t1 * 1.3, d.T * 1.15));
    const a: Axes = { x0: 70, y0: 26, w: 560, h: 220, xmax: tmax, ymax: pmax };
    const X = (t: number) => sx(a, Math.max(0, Math.min(t, tmax))), Y = (p: number) => sy(a, Math.max(0, Math.min(p, pmax)));
    let b = `<rect x="${a.x0}" y="${a.y0}" width="${a.w}" height="${a.h}" class="zone z1"/>`;
    b += `<rect x="${a.x0}" y="${Y(L.p1)}" width="${X(L.t1) - a.x0}" height="${a.y0 + a.h - Y(L.p1)}" class="zone z2"/>`;
    b += `<rect x="${a.x0}" y="${Y(L.p3)}" width="${X(L.t3) - a.x0}" height="${a.y0 + a.h - Y(L.p3)}" class="zone z3"/>`;
    b += axes(a, 'design temperature, °C', 'design pressure, bar', (x) => f(x, 0));
    b += text(X(L.t3) - 6, Y(L.p3) + 16, 'Class III', 'end zl');
    b += text(X(L.t1) - 6, Y(L.p1) + 16, 'Class II', 'end zl');
    b += text((X(L.t1) + a.x0 + a.w) / 2, a.y0 + 22, 'Class I', 'mid zl');
    const px = X(d.T), py = Y(d.P);
    b += circle(px, py, 6, 'pt') + text(px + 10, py - 8, `${f(d.P, 1)} bar · ${f(d.T, 0)} °C`, 'mono');
    b += tag(2, a.x0 - 52, a.y0 + 40) + tag(3, a.x0 + a.w - 10, a.y0 + a.h + 26);
    return svg(W, H, `Pressure–temperature chart: Class III below ${L.p3} bar and ${L.t3} °C, Class I above ${L.p1} bar or ${L.t1} °C, design point in Class ${d.cls}`, b);
  },
  note: 'IACS UR P2 Table 1 (Rev.3, 2023). Class II and III need both pressure and temperature within the limits; either one above the Class II limit makes it Class I. Each class society adds its own notes and exceptions (for example machinery-space fuel lines) — its rules govern.',
  next: [{ href: '/tools/wall-thickness/', label: 'Wall thickness' }, { href: '/guide/#classes', label: 'Piping classes in the guide' }],
};

export const toolSpecs = [sizingSpec, dropSpec, pumpSpec, npshSpec, wallSpec, expansionSpec, hammerSpec, airSpec, bilgeSpec, classSpec];
export { esc };
