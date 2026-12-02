/** The 12 system designers: one spec per system, built from SYSTEMS. */
import type { CalculatorSpec, InputSpec, Status, Values } from './types';
import { SYSTEMS, autoSchedule, type SystemDef } from '../lib/systems';
import { FLUIDS, FITTINGS, MATERIALS, ISO_COLOURS, SCHEDULES, PIPES, type Schedule, type MaterialKey } from '../lib/data';
import { BOM } from '../lib/bom-data';
import { requiredId, pickPipe, pipeOf, line, pump, npsh, pipeMass, contentsMass, mawpB313, airLine, G } from '../lib/hydraulics';
import { f, num } from '../lib/format';
import { svg, text, tag, circle, poly, esc } from '../lib/svg';
import { MATERIAL_OPTIONS } from './common';

export interface SystemData {
  slug: string; name: string; air: boolean;
  dn: number; nps: string; schedule: string; od: number; id: number; wall: number;
  Q: number; v: number; vMin: number; vMax: number; vRec: number;
  H: number; Hs: number; motor: number | null; Pshaft: number; npsha: number | null; npshr: number;
  dp: number; dpS: number; mass: number; full: number; L: number;
  pumpKind: string; losses: { label: string; n: number; K: number; dp: number }[];
  bom: [string, number, string, string][];
  colour: { main: string; band?: string; medium: string } | null;
}

const BOM_SCALE = (sys: SystemDef, loa: number) => (BOM[sys.key] ?? []).map(([item, qty, unit, spec]) => {
  let q = qty;
  if (sys.key === 'Fire & GS' && item.includes('Hydrant')) q = Math.max(2, Math.round(loa / 30));
  if (sys.key === 'Bilge' && item.includes('Strum')) q = Math.max(4, Math.round(loa / 25));
  if (unit === 'lot') q = 1;
  return [item, q, unit === 'lot' && sys.key === 'Fire & GS' && item.includes('Hydrant') ? 'no.' : unit, spec] as [string, number, string, string];
});

function inputsFor(s: SystemDef): InputSpec[] {
  const d = s.defaults, air = s.fluid === 'air';
  const common: InputSpec[] = [
    { kind: 'number', id: 'Q', label: air ? 'Free air delivery' : 'Flow Q', unit: air ? 'Nm³/h' : 'm³/h', default: d.Q, min: 0.01, step: 1, callout: 1 },
    { kind: 'number', id: 'L', label: 'Pipe length (longest run)', unit: 'm', default: d.L, min: 1, step: 1, callout: 2 },
  ];
  const liquid: InputSpec[] = air ? [] : [
    { kind: 'number', id: 'Hs', label: 'Static head', unit: 'm', default: d.Hs, step: 0.5, callout: 3, hint: 'Highest delivery point above the suction level' },
    { kind: 'number', id: 'pOut', label: 'Pressure needed at the outlet', unit: 'bar', default: d.pOut, min: 0, step: 0.1, callout: 4 },
  ];
  const sizing: InputSpec[] = [
    { kind: 'number', id: 'P', label: air ? 'Working pressure' : 'Design pressure', unit: air ? 'bar g' : 'bar', default: d.P, min: 0.1, step: 0.5 },
    { kind: 'number', id: 'v', label: 'Target velocity', unit: 'm/s', default: s.vRec, min: 0.1, step: 0.1, callout: 5, hint: `Design band ${s.vMin}–${s.vMax} m/s` },
    { kind: 'chips', id: 'sch', label: 'Schedule', default: 'auto', options: [{ value: 'auto', label: 'Auto', sub: 'by pressure' }, ...SCHEDULES.map((x) => ({ value: x, label: x }))] },
    { kind: 'select', id: 'mat', label: 'Pipe material', default: s.material, options: MATERIAL_OPTIONS },
  ];
  const fluid = FLUIDS[s.fluid as keyof typeof FLUIDS];
  const process: InputSpec[] = air ? [
    { kind: 'number', id: 'T', label: 'Air temperature', unit: '°C', default: 35, min: -20, max: 150, step: 1 },
  ] : [
    { kind: 'number', id: 'nu', label: 'Viscosity at pumping temp.', unit: 'cSt', default: fluid.nu, min: 0.1, step: 0.1, hint: `${fluid.name} at ${fluid.at}` },
    { kind: 'number', id: 'eq', label: 'Equipment losses', unit: 'bar', default: d.equip, min: 0, step: 0.05, callout: 6, hint: 'Filters, coolers, treatment units' },
    { kind: 'number', id: 'zs', label: 'Suction level above pump', unit: 'm', default: d.zs, step: 0.1, hint: 'Negative = suction lift' },
    { kind: 'number', id: 'Ls', label: 'Suction pipe length', unit: 'm', default: d.Ls, min: 0, step: 0.5 },
    { kind: 'number', id: 'npshr', label: 'Pump NPSHr', unit: 'm', default: s.pump === 'gear' ? 2 : 3, min: 0, step: 0.1 },
    { kind: 'number', id: 'etaP', label: 'Pump efficiency', unit: '%', default: s.pump === 'gear' ? 65 : 72, min: 10, max: 95, step: 1 },
  ];
  return [...common, ...liquid, ...sizing, ...process,
    { kind: 'number', id: 'loa', label: 'Ship length overall', unit: 'm', default: 120, min: 10, max: 450, step: 5, hint: 'Scales hydrants and bilge suctions in the BOM' }];
}

const SUCTION_FITTINGS = { entry: 1, el90: 2, gate: 1 };

function compute(s: SystemDef, v: Values) {
  const air = s.fluid === 'air';
  const Q = num(v.Q), L = num(v.L), P = num(v.P), vt = num(v.v), loa = num(v.loa) ?? 120;
  if (!Q || Q <= 0) return { error: 'Enter a flow greater than 0' };
  if (!L || L <= 0) return { error: 'Enter the pipe length' };
  if (!P || P <= 0) return { error: air ? 'Enter the working pressure' : 'Enter the design pressure' };
  if (!vt || vt <= 0) return { error: 'Enter a target velocity' };
  const sch: Schedule = v.sch === 'auto' || !SCHEDULES.includes(v.sch as Schedule) ? autoSchedule(P, s.slug) : (v.sch as Schedule);
  const mat = MATERIALS[(String(v.mat) in MATERIALS ? String(v.mat) : s.material) as MaterialKey];
  const steel = mat.key === 'cs' || mat.key === 'gi' || mat.key === 'cs-aged';

  if (air) {
    // size on the actual (compressed) volume flow at working pressure
    const Tk = (num(v.T) ?? 35) + 273.15, ratio = (101325 / (P * 1e5 + 101325)) * (Tk / 273.15);
    const Qact = Q * ratio, req = requiredId(Qact, vt), p = pickPipe(Qact, vt, s.vMin, s.vMax, sch);
    if (!p) return { error: 'Needs more than DN500 — split the main or raise the velocity' };
    const Leq = FITTINGS.reduce((acc, x) => acc + (s.fittings[x.key] ?? 0) * (x.LD ?? 0) * (p.id / 1000), 0);
    // step up from the band choice until the drop is within 5 % of supply
    let pp = p, Leq2 = Leq, a = airLine({ fad: Q, p1: P, T: Tk - 273.15, L: L + Leq, id: p.id, rough: mat.rough });
    while ((a.choked || a.dpPct > 5) && pp.dn < 500) {
      const nx = PIPES[PIPES.findIndex((x) => x.dn === pp.dn) + 1];
      if (!nx) break;
      pp = pipeOf(nx, sch);
      Leq2 = FITTINGS.reduce((acc, x) => acc + (s.fittings[x.key] ?? 0) * (x.LD ?? 0) * (pp.id / 1000), 0);
      a = airLine({ fad: Q, p1: P, T: Tk - 273.15, L: L + Leq2, id: pp.id, rough: mat.rough });
    }
    if (a.choked) return { error: 'This pipe cannot pass the flow — choose a larger size' };
    const inBand = a.v1 <= s.vMax, status: Status = inBand && a.dpPct <= 5 ? 'pass' : 'warn';
    const mass = pipeMass(pp.od, pp.wall, mat.dens);
    const data: SystemData = {
      slug: s.slug, name: s.name, air: true, dn: pp.dn, nps: pp.nps, schedule: sch, od: pp.od, id: pp.id, wall: pp.wall,
      Q, v: a.v1, vMin: s.vMin, vMax: s.vMax, vRec: s.vRec, H: 0, Hs: 0, motor: null, Pshaft: 0, npsha: null, npshr: 0,
      dp: a.dp, dpS: 0, mass: mass * L, full: mass * L, L, pumpKind: s.pump, losses: [], bom: BOM_SCALE(s, loa), colour: s.colour ? { main: ISO_COLOURS[s.colour.main].hex, band: s.colour.band ? ISO_COLOURS[s.colour.band].hex : undefined, medium: s.colour.medium } : null,
    };
    return {
      status,
      verdict: `DN${pp.dn} ${sch} · ${f(a.dp, 3)} bar drop (${f(a.dpPct, 1)} %)`,
      detail: `${f(Qact, 1)} m³/h actual at ${f(P, 0)} bar g · ${f(a.v1, 1)} m/s${inBand ? (a.v1 < s.vMin ? ' — sized up to keep the drop within 5 %' : '') : ` — above ${s.vMax} m/s`}`,
      hero: { label: 'Main size', value: `DN${pp.dn}`, unit: sch, sub: '' },
      side: { label: 'Velocity', value: f(a.v1, 1), sub: `m/s · band ${s.vMin}–${s.vMax}` },
      values: [
        { group: 'Pipe', label: 'Size', value: `DN${pp.dn} · ${pp.nps}`, unit: '' },
        { group: 'Pipe', label: 'OD × wall', value: `${f(pp.od, 1)} × ${f(pp.wall, 2)}`, unit: 'mm' },
        { group: 'Pipe', label: 'Bore', value: f(pp.id, 1), unit: 'mm' },
        { group: 'Pipe', label: 'Required bore', value: f(req, 1), unit: 'mm' },
        { group: 'Flow', label: 'Actual flow', value: f(Qact, 1), unit: 'm³/h' },
        { group: 'Flow', label: 'Velocity in / out', value: `${f(a.v1, 1)} / ${f(a.v2, 1)}`, unit: 'm/s' },
        { group: 'Flow', label: 'Pressure drop', value: f(a.dp, 3), unit: 'bar' },
        { group: 'Flow', label: 'Drop of supply', value: f(a.dpPct, 2), unit: '%' },
        { group: 'Flow', label: 'Fittings as pipe', value: f(Leq2, 1), unit: 'm' },
        { group: 'Material', label: 'Steel weight', value: f(mass * L, 0), unit: 'kg' },
        { group: 'Material', label: 'MAWP (A106 B, c 1 mm)', value: steel ? f(mawpB313({ od: pp.od, S: 138, E: 1, W: 1, Y: 0.4, c: 1, mill: 12.5, wall: pp.wall }), 0) : '—', unit: 'bar' },
      ],
      steps: [
        { expr: `Q_act = FAD·(p_n/p)·(T/T_n) = ${f(Q, 1)}·${f(ratio, 4)}`, result: `${f(Qact, 1)} m³/h` },
        { expr: `d = √(4Q/(πv)) at ${f(vt, 1)} m/s; size in band closest to target`, result: `${f(req, 1)} mm → DN${pp.dn}` },
        { expr: `L_eq = L + Σn·(L/D)·D = ${f(L, 0)} + ${f(Leq2, 1)}`, result: `${f(L + Leq2, 1)} m` },
        { expr: `p₁² − p₂² = f·(L/D)·G²·R·T`, result: `Δp ${f(a.dp, 3)} bar` },
      ],
      data: data as unknown as Record<string, unknown>,
    };
  }

  const fl = FLUIDS[s.fluid as keyof typeof FLUIDS];
  const nu = num(v.nu) ?? fl.nu, Hs = num(v.Hs) ?? 0, pOut = num(v.pOut) ?? 0, eq = num(v.eq) ?? 0;
  const zs = num(v.zs) ?? 0, Ls = num(v.Ls) ?? 0, npshr = num(v.npshr) ?? 3, eP = (num(v.etaP) ?? 72) / 100;
  if (!(nu > 0)) return { error: 'Enter the viscosity' };
  const req = requiredId(Q, vt), p = pickPipe(Q, vt, s.vMin, s.vMax, sch);
  if (!p) return { error: `Needs a bore of ${f(req, 0)} mm — beyond DN500; split the flow` };
  const dl = line({ Q, id: p.id, L, rho: fl.rho, nu, rough: mat.rough, fittings: s.fittings, equipBar: eq });
  const sl = Ls > 0 ? line({ Q, id: p.id, L: Ls, rho: fl.rho, nu, rough: mat.rough, fittings: SUCTION_FITTINGS }) : null;
  const hf = dl.hf + (sl?.hf ?? 0);
  const pu = pump({ Q, rho: fl.rho, Hs, hf, pOut, margin: 10, etaP: eP, etaM: 0.92, motorMargin: 10 });
  const ns = npsh({ pSurfAbs: 101.325, zs, hfs: sl?.hf ?? 0, pv: fl.pv, rho: fl.rho, npshr, margin: 0.5 });
  const mpw = steel ? mawpB313({ od: p.od, S: 138, E: 1, W: 1, Y: 0.4, c: 1.5, mill: 12.5, wall: p.wall }) : null;
  const vA = dl.v, inBand = vA >= s.vMin && vA <= s.vMax;
  const issues = [!inBand && `velocity ${f(vA, 2)} m/s outside ${s.vMin}–${s.vMax}`, !ns.ok && `NPSHa ${f(ns.npsha, 1)} m below NPSHr + 0.5 m`, mpw !== null && mpw < P && `${sch} MAWP ${f(mpw, 0)} bar < ${f(P, 0)} bar`, !pu.motor && 'motor above 500 kW'].filter(Boolean) as string[];
  const status: Status = issues.length === 0 ? 'pass' : (!ns.ok && ns.npsha < npshr) || (mpw !== null && mpw < P) ? 'fail' : 'warn';
  const mass = pipeMass(p.od, p.wall, mat.dens), cont = contentsMass(p.id, fl.rho);
  const losses = [
    { label: 'Straight pipe', n: 1, K: dl.f * (L / (p.id / 1000)), dp: dl.dpPipe },
    ...dl.perFitting.map((x) => ({ label: x.label, n: x.n, K: x.K, dp: (x.h * fl.rho * G) / 1e5 })),
    ...(eq > 0 ? [{ label: 'Equipment (filters, coolers…)', n: 1, K: 0, dp: eq }] : []),
    ...(sl ? [{ label: 'Suction line', n: 1, K: 0, dp: sl.dp }] : []),
  ];
  const data: SystemData = {
    slug: s.slug, name: s.name, air: false, dn: p.dn, nps: p.nps, schedule: sch, od: p.od, id: p.id, wall: p.wall,
    Q, v: vA, vMin: s.vMin, vMax: s.vMax, vRec: s.vRec, H: pu.H, Hs: Hs + pu.Hp, motor: pu.motor, Pshaft: pu.Pshaft, npsha: ns.npsha, npshr,
    dp: dl.dp, dpS: sl?.dp ?? 0, mass: mass * (L + Ls), full: (mass + cont) * (L + Ls), L, pumpKind: s.pump, losses, bom: BOM_SCALE(s, loa),
    colour: s.colour ? { main: ISO_COLOURS[s.colour.main].hex, band: s.colour.band ? ISO_COLOURS[s.colour.band].hex : undefined, medium: s.colour.medium } : null,
  };
  return {
    status,
    verdict: issues.length ? `DN${p.dn} ${sch} — check: ${issues.join('; ')}` : `DN${p.dn} ${sch} · ${pu.H > 300 ? `${f((pu.H * fl.rho * G) / 1e5, 0)} bar` : `${f(pu.H, 1)} m head`} · ${pu.motor} kW motor`,
    detail: `${f(vA, 2)} m/s · ${dl.regime} flow · ΔP ${f(dl.dp + (sl?.dp ?? 0), 2)} bar · NPSHa ${f(ns.npsha, 1)} m`,
    hero: { label: 'Main size', value: `DN${p.dn}`, unit: sch, sub: '' },
    side: { label: 'Pump motor', value: pu.motor ? `${pu.motor}` : '—', sub: pu.H > 300 ? `kW · ${f((pu.H * fl.rho * G) / 1e5, 0)} bar` : `kW · ${f(pu.H, 1)} m head` },
    values: [
      { group: 'Pipe', label: 'Size', value: `DN${p.dn} · ${p.nps}`, unit: '' },
      { group: 'Pipe', label: 'OD × wall', value: `${f(p.od, 1)} × ${f(p.wall, 2)}`, unit: 'mm' },
      { group: 'Pipe', label: 'Bore (required)', value: `${f(p.id, 1)} (${f(req, 1)})`, unit: 'mm' },
      { group: 'Pipe', label: 'Velocity', value: f(vA, 2), unit: 'm/s' },
      { group: 'Hydraulics', label: 'Reynolds number', value: f(dl.Re, 0), unit: '' },
      { group: 'Hydraulics', label: 'Friction factor', value: f(dl.f, 4), unit: '' },
      { group: 'Hydraulics', label: 'Delivery line Δp', value: f(dl.dp, 3), unit: 'bar' },
      { group: 'Hydraulics', label: 'Suction line Δp', value: f(sl?.dp ?? 0, 3), unit: 'bar' },
      { group: 'Pump', label: 'Total head (+10 %)', value: f(pu.H, 1), unit: 'm' },
      { group: 'Pump', label: 'Discharge pressure', value: f((pu.H * fl.rho * G) / 1e5, 2), unit: 'bar' },
      { group: 'Pump', label: 'Shaft power', value: f(pu.Pshaft, 2), unit: 'kW' },
      { group: 'Pump', label: 'NPSHa / NPSHr', value: `${f(ns.npsha, 1)} / ${f(npshr, 1)}`, unit: 'm' },
      { group: 'Material', label: mat.name, value: f(mass * (L + Ls), 0), unit: 'kg steel' },
      { group: 'Material', label: 'Weight full', value: f((mass + cont) * (L + Ls), 0), unit: 'kg' },
      { group: 'Material', label: `MAWP ${sch}`, value: mpw === null ? 'maker data' : f(mpw, 0), unit: mpw === null ? '' : 'bar' },
      { group: 'Material', label: 'Hydrotest 1.5 × P', value: f(1.5 * P, 1), unit: 'bar' },
    ],
    steps: [
      { expr: `d = √(4Q/(πv)) = √(4·${f(Q / 3600, 4)}/(π·${f(vt, 2)}))`, result: `${f(req, 1)} mm` },
      { expr: `${v.sch === 'auto' ? `auto ${sch} at ${f(P, 0)} bar · ` : ''}size in ${s.vMin}–${s.vMax} m/s closest to ${f(vt, 1)} m/s`, result: `DN${p.dn}, ID ${f(p.id, 1)} mm` },
      { expr: `Re = vD/ν = ${f(vA, 2)}·${f(p.id / 1000, 4)}/${nu}e-6 → Colebrook`, result: `f = ${f(dl.f, 4)}` },
      { expr: `h_f = f·L/D·v²/2g + ΣK·v²/2g + equipment + suction`, result: `${f(hf, 2)} m` },
      { expr: `H = (Hs + h_f + p_out/ρg)·1.10 = (${f(Hs, 1)} + ${f(hf, 2)} + ${f(pu.Hp, 2)})·1.10`, result: `${f(pu.H, 2)} m` },
      { expr: `P = ρgQH/η = ${fl.rho}·9.81·${f(Q / 3600, 4)}·${f(pu.H, 2)}/${f(eP, 2)} → +10 % → IEC`, result: pu.motor ? `${f(pu.Pshaft, 2)} kW → ${pu.motor} kW` : '—' },
      { expr: `NPSHa = p_atm/ρg + z_s − h_fs − p_v/ρg = ${f(ns.hp, 2)} + ${f(zs, 2)} − ${f(sl?.hf ?? 0, 2)} − ${f(ns.hv, 2)}`, result: `${f(ns.npsha, 2)} m` },
    ],
    data: data as unknown as Record<string, unknown>,
  };
}

/* ---------------- schematic ---------------- */
function schematic(s: SystemDef, _v: Values, r: { data?: Record<string, unknown> } | null) {
  const W = 580, H = 300, d = r?.data as SystemData | undefined;
  const n = s.flow.length, x0 = 6, gap = (W - 2 * x0) / n, bw = Math.min(92, gap - 14), cy = 132;
  const main = s.colour ? ISO_COLOURS[s.colour.main].hex : null, band = s.colour?.band ? ISO_COLOURS[s.colour.band].hex : null;
  const pipeAttr = main ? `stroke="${main}"` : '';
  let b = '';
  // pipe runs between blocks
  for (let i = 0; i < n - 1; i++) {
    const xa = x0 + gap * i + gap / 2 + bw / 2, xb = x0 + gap * (i + 1) + gap / 2 - bw / 2;
    b += `<line x1="${xa.toFixed(1)}" y1="${cy}" x2="${xb.toFixed(1)}" y2="${cy}" class="pipe-run" ${pipeAttr}/>`;
    if (band) { const m = (xa + xb) / 2; b += `<rect x="${(m - 5).toFixed(1)}" y="${cy - 5}" width="10" height="10" fill="${band}" class="band"/>`; }
    const ax = xb - 4; b += poly([[ax, cy], [ax - 9, cy - 6], [ax - 9, cy + 6]], 'flowhead');
  }
  s.flow.forEach((label, i) => {
    const cx = x0 + gap * i + gap / 2;
    if (label === 'pump') {
      // main + standby in parallel
      b += `<path d="M${cx - bw / 2} ${cy} H${cx - 26} M${cx + 26} ${cy} H${cx + bw / 2} M${cx - 26} ${cy - 34} V${cy + 34} M${cx + 26} ${cy - 34} V${cy + 34}" class="pipe-run thin" ${pipeAttr}/>`;
      for (const [k, yy] of [['main', cy - 34], ['standby', cy + 34]] as const) {
        b += `<line x1="${cx - 26}" y1="${yy}" x2="${cx + 26}" y2="${yy}" class="pipe-run thin" ${pipeAttr}/>`;
        if (s.pump === 'compressor') b += `<rect x="${cx - 16}" y="${yy - 14}" width="32" height="28" rx="6" class="pump"/>` + text(cx, yy + 4, 'C', 'mid pumpch');
        else b += circle(cx, yy, 15, 'pump') + poly([[cx - 7, yy - 9], [cx + 11, yy], [cx - 7, yy + 9]], 'pumptri');
        b += text(cx, yy + (k === 'main' ? -21 : 29), k, 'legend mid');
      }
      if (d && !d.air) b += text(cx, cy + 78, d.motor ? `${d.motor} kW · ${f(d.H, 0)} m` : '', 'mono mid small');
      b += tag(4, cx + 34, cy - 58);
    } else {
      const w = bw, h = 52;
      b += `<rect x="${(cx - w / 2).toFixed(1)}" y="${cy - h / 2}" width="${w.toFixed(1)}" height="${h}" rx="9" class="block"/>`;
      const words = label.split(' '), lines: string[] = [];
      words.forEach((wd) => { const last = lines[lines.length - 1]; if (last && (last + ' ' + wd).length <= 10) lines[lines.length - 1] = last + ' ' + wd; else lines.push(wd); });
      lines.slice(0, 2).forEach((t, k) => { b += text(cx, cy + 5 + (k - (Math.min(lines.length, 2) - 1) / 2) * 15, t, 'mid blocktext'); });
    }
  });
  // header data line
  if (d) {
    b += text(x0 + 4, 28, `DN${d.dn} ${d.schedule} · ${f(d.Q, 1)} ${d.air ? 'Nm³/h' : 'm³/h'} · ${f(d.v, 2)} m/s · Δp ${f(d.dp + d.dpS, 2)} bar`, 'mono big');
  } else b += text(x0, 30, 'Enter the design data', 'cap');
  // velocity band strip
  if (d) {
    const bx = 10, by = 236, bwid = W - 20, lo = 0, hi = d.vMax * 1.4, X = (val: number) => bx + ((val - lo) / (hi - lo)) * bwid;
    b += `<rect x="${bx}" y="${by}" width="${bwid}" height="10" rx="5" class="vtrack"/>`;
    b += `<rect x="${X(d.vMin).toFixed(1)}" y="${by}" width="${(X(d.vMax) - X(d.vMin)).toFixed(1)}" height="10" class="vband"/>`;
    const vx = Math.min(bx + bwid, X(d.v));
    b += poly([[vx, by - 2], [vx - 6, by - 12], [vx + 6, by - 12]], (d.air || d.v >= d.vMin) && d.v <= d.vMax ? 'vok' : 'vbad');
    b += text(X(d.vMin), by + 26, `${d.vMin}`, 'legend mid') + text(X(d.vMax), by + 26, `${d.vMax} m/s`, 'legend mid') + text(vx, by - 16, `${f(d.v, 2)}`, 'mono mid');
    b += text(bx, by + 44, s.colour ? `ISO 14726: ${ISO_COLOURS[s.colour.main].name}${s.colour.band ? ` / ${ISO_COLOURS[s.colour.band].name}` : ''} — ${s.colour.medium}` : 'Pipe colour: per yard standard', 'legend');
    b += text(bx + bwid, by + 44, 'design velocity band', 'legend end');
  }
  return svg(W, H, `${s.name} system schematic`, b);
}

export const systemSpecs: CalculatorSpec[] = SYSTEMS.map((s) => ({
  key: `sys-${s.slug}`, slug: s.slug, base: 'systems', title: `${s.name} System`, section: 'Systems',
  summary: s.summary,
  description: `${s.name} piping system designer for ships: pipe size and schedule, velocity band, pressure drop, pump head and motor, NPSH, material, weight and bill of materials, with a live schematic.`,
  valueCount: 16, stepCount: 7, hasSide: true,
  inputs: inputsFor(s),
  compute: (v) => compute(s, v),
  diagram: (v, r) => schematic(s, v, r),
  note: `Typical values: ${FLUIDS[s.fluid as keyof typeof FLUIDS]?.name ?? 'Air'} properties, fittings by equivalent length, 10 % head margin, 92 % motor efficiency, NPSH margin 0.5 m${s.fluid === 'air' ? '' : ''}. MAWP uses ASME B31.3 with A106 Gr. B (S 138 MPa), 1.5 mm corrosion and 12.5 % mill tolerance. Class rules govern minimum wall thickness and materials.`,
  next: [{ href: '/tools/pressure-drop/', label: 'Detailed pressure drop' }, { href: '/tools/wall-thickness/', label: 'Wall thickness' }, { href: '/project/', label: 'Project overview (all systems)' }],
}));
export { esc };
