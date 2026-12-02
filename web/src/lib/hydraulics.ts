/**
 * ShipPipe hydraulics — pure functions, SI inside, practical units at the edges:
 * flow m³/h · length m · diameter mm · pressure bar (gauge unless named abs) · head m · power kW.
 */
import { PIPES, FITTINGS, MOTORS, type Schedule, type PipeSize } from './data';

export const G = 9.80665;
const LOG10 = Math.log10;

/* ---------------- pipe geometry ---------------- */
export interface Pipe { dn: number; nps: string; od: number; wall: number; id: number; area: number; schedule: Schedule }
export function pipeOf(p: PipeSize, sch: Schedule): Pipe {
  const wall = p.wall[sch], id = p.od - 2 * wall;
  return { dn: p.dn, nps: p.nps, od: p.od, wall, id, area: (Math.PI / 4) * (id / 1000) ** 2, schedule: sch };
}
export const pipeByDn = (dn: number, sch: Schedule) => { const p = PIPES.find((x) => x.dn === dn); return p ? pipeOf(p, sch) : null; };

/** Inside diameter (mm) that gives velocity v (m/s) at flow Q (m³/h) */
export const requiredId = (Q: number, v: number) => Math.sqrt((4 * (Q / 3600)) / (Math.PI * v)) * 1000;
export const velocity = (Q: number, idMm: number) => (Q / 3600) / ((Math.PI / 4) * (idMm / 1000) ** 2);

/** Smallest standard pipe whose bore meets reqId; null when even DN500 is too small */
export function selectPipe(reqId: number, sch: Schedule): Pipe | null {
  for (const p of PIPES) { const x = pipeOf(p, sch); if (x.id >= reqId) return x; }
  return null;
}

/**
 * Size inside a design band: among standard sizes whose velocity lies in [vMin, vMax], take the one
 * closest to the target; if none, the smallest size that keeps v ≤ vMax.
 */
export function pickPipe(Q: number, vt: number, vMin: number, vMax: number, sch: Schedule): Pipe | null {
  const all = PIPES.map((p) => pipeOf(p, sch)).map((x) => ({ x, v: velocity(Q, x.id) }));
  const inBand = all.filter((c) => c.v >= vMin && c.v <= vMax);
  if (inBand.length) return inBand.reduce((a, b) => (Math.abs(b.v - vt) < Math.abs(a.v - vt) ? b : a)).x;
  return all.find((c) => c.v <= vMax)?.x ?? null;
}

/** Steel mass per metre (kg/m) and contents per metre (kg/m) */
export const pipeMass = (od: number, wall: number, dens = 7850) => (Math.PI / 4) * ((od / 1000) ** 2 - ((od - 2 * wall) / 1000) ** 2) * dens;
export const contentsMass = (id: number, rho: number) => (Math.PI / 4) * (id / 1000) ** 2 * rho;

/* ---------------- friction ---------------- */
export const reynolds = (v: number, idMm: number, nuCst: number) => (v * (idMm / 1000)) / (nuCst * 1e-6);

/** Colebrook–White, iterated to 1e-10 */
export function colebrook(Re: number, eD: number): number {
  let f = 0.25 / LOG10(eD / 3.7 + 5.74 / Re ** 0.9) ** 2;   // Swamee–Jain start
  for (let i = 0; i < 60; i++) {
    const n = (-2 * LOG10(eD / 3.7 + 2.51 / (Re * Math.sqrt(f)))) ** -2;
    if (Math.abs(n - f) < 1e-10) return n;
    f = n;
  }
  return f;
}
export type Regime = 'laminar' | 'transitional' | 'turbulent';
/** Darcy friction factor: 64/Re below 2300, Colebrook above 4000, linear blend between */
export function friction(Re: number, eD: number): { f: number; regime: Regime } {
  if (Re <= 0) return { f: 0, regime: 'laminar' };
  if (Re < 2300) return { f: 64 / Re, regime: 'laminar' };
  if (Re >= 4000) return { f: colebrook(Re, eD), regime: 'turbulent' };
  const t = (Re - 2300) / 1700;
  return { f: (1 - t) * (64 / 2300) + t * colebrook(4000, eD), regime: 'transitional' };
}
/** Fully turbulent friction factor of the pipe (used to turn fitting L/D into K) */
export const frictionT = (eD: number) => (-2 * LOG10(eD / 3.7)) ** -2;

/* ---------------- line pressure drop ---------------- */
export type FittingCounts = Record<string, number>;
export interface LineIn { Q: number; id: number; L: number; rho: number; nu: number; rough: number; fittings: FittingCounts; dz?: number; equipBar?: number }
export interface LineOut {
  v: number; Re: number; f: number; fT: number; regime: Regime; eD: number;
  Kfit: number; Lstraight: number; hv: number;          // velocity head m
  hfPipe: number; hfFit: number; hfEquip: number; hf: number;   // friction heads m
  dpPipe: number; dpFit: number; dp: number;           // bar (friction incl. equipment)
  perFitting: { key: string; label: string; n: number; K: number; h: number }[];
}
export function line(i: LineIn): LineOut {
  const v = velocity(i.Q, i.id), Re = reynolds(v, i.id, i.nu), eD = i.rough / i.id;
  const { f, regime } = friction(Re, eD), fT = frictionT(eD), hv = v * v / (2 * G);
  const perFitting = FITTINGS.filter((x) => (i.fittings[x.key] ?? 0) > 0).map((x) => {
    const n = i.fittings[x.key]!, K = x.K ?? (x.LD! * fT);
    return { key: x.key, label: x.label, n, K, h: n * K * hv };
  });
  const Kfit = perFitting.reduce((s, x) => s + x.n * x.K, 0);
  const hfPipe = f * (i.L / (i.id / 1000)) * hv, hfFit = Kfit * hv;
  const hfEquip = ((i.equipBar ?? 0) * 1e5) / (i.rho * G);
  const hf = hfPipe + hfFit + hfEquip, toBar = (h: number) => (h * i.rho * G) / 1e5;
  return { v, Re, f, fT, regime, eD, Kfit, Lstraight: i.L, hv, hfPipe, hfFit, hfEquip, hf, dpPipe: toBar(hfPipe), dpFit: toBar(hfFit), dp: toBar(hf), perFitting };
}

/* ---------------- pumps ---------------- */
export const nextMotor = (kW: number) => MOTORS.find((m) => m >= kW) ?? null;
export interface PumpIn { Q: number; rho: number; Hs: number; hf: number; pOut?: number; margin: number; etaP: number; etaM: number; motorMargin: number }
export interface PumpOut { H: number; Hnet: number; Hp: number; Phyd: number; Pshaft: number; Pmotor: number; motor: number | null; Pelec: number }
/** Total head = static lift + friction + outlet pressure head, plus a design margin (%) */
export function pump(i: PumpIn): PumpOut {
  const Hp = ((i.pOut ?? 0) * 1e5) / (i.rho * G);
  const Hnet = i.Hs + i.hf + Hp, H = Hnet * (1 + i.margin / 100);
  const Phyd = (i.rho * G * (i.Q / 3600) * H) / 1000, Pshaft = Phyd / i.etaP;
  const Pmotor = Pshaft * (1 + i.motorMargin / 100);
  return { H, Hnet, Hp, Phyd, Pshaft, Pmotor, motor: nextMotor(Pmotor), Pelec: Pshaft / i.etaM };
}
/** System curve through the duty point: H(Q) = Hs + (Hd − Hs)(Q/Qd)² */
export const systemCurve = (Hs: number, Qd: number, Hd: number) => (Q: number) => Hs + (Hd - Hs) * (Q / Qd) ** 2;
/** Illustrative centrifugal curve through the duty point with shut-off head 1.2·Hd */
export const centrifugalCurve = (Qd: number, Hd: number, shutoff = 1.2) => {
  const H0 = shutoff * Hd, Qmax = Qd / Math.sqrt(1 - Hd / H0);
  return { H0, Qmax, at: (Q: number) => Math.max(0, H0 * (1 - (Q / Qmax) ** 2)) };
};

/* ---------------- NPSH ---------------- */
/** Water vapour pressure, kPa (Antoine, 1–100 °C) */
export const waterVapour = (T: number) => (10 ** (8.07131 - 1730.63 / (233.426 + T))) * 0.133322;
export interface NpshIn { pSurfAbs: number; zs: number; hfs: number; pv: number; rho: number; npshr: number; margin: number }
/** pSurfAbs kPa (tank surface, absolute) · zs m (+ flooded, − lift) · hfs m suction losses · pv kPa */
export function npsh(i: NpshIn) {
  const hp = (i.pSurfAbs * 1000) / (i.rho * G), hv = (i.pv * 1000) / (i.rho * G);
  const a = hp + i.zs - i.hfs - hv;
  return { hp, hv, npsha: a, need: i.npshr + i.margin, spare: a - i.npshr, ok: a >= i.npshr + i.margin };
}

/* ---------------- wall thickness, ASME B31.3 304.1.2 ---------------- */
export interface WallIn { P: number; od: number; S: number; E: number; W: number; Y: number; c: number; mill: number }
/** P bar · od mm · S MPa · c corrosion/thread allowance mm · mill under-tolerance % */
export function wallB313(i: WallIn) {
  const Pm = i.P / 10;                                       // bar → MPa
  const t = (Pm * i.od) / (2 * (i.S * i.E * i.W + Pm * i.Y));
  const tm = t + i.c, tNom = tm / (1 - i.mill / 100);
  return { t, tm, tNom, thinOk: t < i.od / 6 };
}
/** Maximum allowable pressure (bar) for a given nominal wall */
export function mawpB313(i: Omit<WallIn, 'P'> & { wall: number }) {
  const t = i.wall * (1 - i.mill / 100) - i.c;
  if (t <= 0) return 0;
  return 10 * (2 * t * i.S * i.E * i.W) / (i.od - 2 * t * i.Y);
}

/* ---------------- thermal expansion ---------------- */
export function expansion(i: { L: number; dT: number; alpha: number; E: number; od: number; wall: number; Sa: number }) {
  const dL = i.alpha * 1e-6 * i.L * i.dT * 1000;                       // mm
  const A = (Math.PI / 4) * (i.od ** 2 - (i.od - 2 * i.wall) ** 2);   // mm²
  const sigma = i.E * 1000 * i.alpha * 1e-6 * Math.abs(i.dT);           // MPa, fully restrained
  const F = (sigma * A) / 1000;                                         // kN
  const leg = Math.sqrt((3 * i.E * 1000 * i.od * Math.abs(dL)) / i.Sa); // mm, guided cantilever
  return { dL, A, sigma, F, leg };
}

/* ---------------- water hammer ---------------- */
export function hammer(i: { L: number; v: number; rho: number; K: number; id: number; wall: number; E: number; tc: number; pOp: number }) {
  const Kp = i.K * 1e9, Ep = i.E * 1e9;
  const a = Math.sqrt(Kp / i.rho / (1 + (Kp * i.id) / (Ep * i.wall)));   // Korteweg wave speed m/s
  const a0 = Math.sqrt(Kp / i.rho);
  const tcrit = (2 * i.L) / a;
  const dpJ = (i.rho * a * i.v) / 1e5;                                    // bar, Joukowsky
  const fast = i.tc <= tcrit;
  const dp = fast ? dpJ : dpJ * (tcrit / i.tc);                          // slow closure (Michaud)
  return { a, a0, tcrit, dpJ, dp, fast, pMax: i.pOp + dp };
}

/* ---------------- compressed air, isothermal ---------------- */
export const R_AIR = 287.05;
/** FAD Nm³/h (0 °C, 1.01325 bar abs) · p1 bar g · T °C · L m (incl. fitting allowance) · id mm · rough mm */
export function airLine(i: { fad: number; p1: number; T: number; L: number; id: number; rough: number }) {
  const P0 = 101325, Tk = i.T + 273.15, p1 = (i.p1 * 1e5) + P0;
  const mdot = (i.fad / 3600) * (P0 / (R_AIR * 273.15));                 // kg/s
  const A = (Math.PI / 4) * (i.id / 1000) ** 2, Gm = mdot / A;           // kg/m²s
  const rho1 = p1 / (R_AIR * Tk), v1 = Gm / rho1;
  const mu = 1.716e-5 * (Tk / 273.15) ** 1.5 * (273.15 + 110.4) / (Tk + 110.4); // Sutherland
  const Re = (Gm * (i.id / 1000)) / mu, eD = i.rough / i.id;
  const { f } = friction(Re, eD);
  const k = f * (i.L / (i.id / 1000)) * Gm * Gm * R_AIR * Tk;
  const p2sq = p1 * p1 - k;
  const p2 = p2sq > 0 ? Math.sqrt(p2sq) : 0;
  return { mdot, rho1, v1, Re, f, p1, p2, dp: (p1 - p2) / 1e5, dpPct: ((p1 - p2) / (p1 - P0)) * 100, v2: p2 > 0 ? Gm / (p2 / (R_AIR * Tk)) : Infinity, choked: p2sq <= 0 };
}

/* ---------------- rules ---------------- */
/** Main bilge line bore (mm) and minimum bilge pump capacity (m³/h) — SOLAS II-1 / class rules, cargo ships */
export function bilgeRule(L: number, B: number, D: number) {
  const d = 25 + 1.68 * Math.sqrt(L * (B + D));
  return { d, Q: 5.75e-3 * d * d };
}
