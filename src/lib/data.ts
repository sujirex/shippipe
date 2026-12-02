/**
 * ShipPipe reference data. Sources are named next to each table; typical values are labelled as such
 * in the UI, and the user can override every one of them on the calculator pages.
 */

/* ------------------------------------------------------------------ */
/* Pipe dimensions — ASME B36.10M (welded and seamless wrought steel)   */
/* OD and wall in mm. Schedules 40, 80, 160.                           */
/* ------------------------------------------------------------------ */
export type Schedule = 'SCH 40' | 'SCH 80' | 'SCH 160';
export const SCHEDULES: Schedule[] = ['SCH 40', 'SCH 80', 'SCH 160'];
export interface PipeSize { dn: number; nps: string; od: number; wall: Record<Schedule, number> }

export const PIPES: PipeSize[] = [
  { dn: 15, nps: '1/2"', od: 21.3, wall: { 'SCH 40': 2.77, 'SCH 80': 3.73, 'SCH 160': 4.78 } },
  { dn: 20, nps: '3/4"', od: 26.7, wall: { 'SCH 40': 2.87, 'SCH 80': 3.91, 'SCH 160': 5.56 } },
  { dn: 25, nps: '1"', od: 33.4, wall: { 'SCH 40': 3.38, 'SCH 80': 4.55, 'SCH 160': 6.35 } },
  { dn: 32, nps: '1-1/4"', od: 42.2, wall: { 'SCH 40': 3.56, 'SCH 80': 4.85, 'SCH 160': 6.35 } },
  { dn: 40, nps: '1-1/2"', od: 48.3, wall: { 'SCH 40': 3.68, 'SCH 80': 5.08, 'SCH 160': 7.14 } },
  { dn: 50, nps: '2"', od: 60.3, wall: { 'SCH 40': 3.91, 'SCH 80': 5.54, 'SCH 160': 8.74 } },
  { dn: 65, nps: '2-1/2"', od: 73.0, wall: { 'SCH 40': 5.16, 'SCH 80': 7.01, 'SCH 160': 9.53 } },
  { dn: 80, nps: '3"', od: 88.9, wall: { 'SCH 40': 5.49, 'SCH 80': 7.62, 'SCH 160': 11.13 } },
  { dn: 100, nps: '4"', od: 114.3, wall: { 'SCH 40': 6.02, 'SCH 80': 8.56, 'SCH 160': 13.49 } },
  { dn: 125, nps: '5"', od: 141.3, wall: { 'SCH 40': 6.55, 'SCH 80': 9.53, 'SCH 160': 15.88 } },
  { dn: 150, nps: '6"', od: 168.3, wall: { 'SCH 40': 7.11, 'SCH 80': 10.97, 'SCH 160': 18.26 } },
  { dn: 200, nps: '8"', od: 219.1, wall: { 'SCH 40': 8.18, 'SCH 80': 12.70, 'SCH 160': 23.01 } },
  { dn: 250, nps: '10"', od: 273.1, wall: { 'SCH 40': 9.27, 'SCH 80': 15.09, 'SCH 160': 28.58 } },
  { dn: 300, nps: '12"', od: 323.9, wall: { 'SCH 40': 10.31, 'SCH 80': 17.48, 'SCH 160': 33.32 } },
  { dn: 350, nps: '14"', od: 355.6, wall: { 'SCH 40': 11.13, 'SCH 80': 19.05, 'SCH 160': 35.71 } },
  { dn: 400, nps: '16"', od: 406.4, wall: { 'SCH 40': 12.70, 'SCH 80': 21.44, 'SCH 160': 40.49 } },
  { dn: 450, nps: '18"', od: 457.2, wall: { 'SCH 40': 14.27, 'SCH 80': 23.83, 'SCH 160': 45.24 } },
  { dn: 500, nps: '20"', od: 508.0, wall: { 'SCH 40': 15.09, 'SCH 80': 26.19, 'SCH 160': 50.01 } },
];

/* ------------------------------------------------------------------ */
/* Fluids at a typical design temperature (user can override ν and ρ)  */
/* ------------------------------------------------------------------ */
export type FluidKey = 'sw' | 'fw' | 'hfo' | 'mdo' | 'lo' | 'hyd' | 'sewage';
export interface Fluid { key: FluidKey; name: string; at: string; rho: number; nu: number; pv: number; K: number }
/** rho kg/m³ · nu kinematic viscosity cSt (mm²/s) · pv vapour pressure kPa · K bulk modulus GPa */
export const FLUIDS: Record<FluidKey, Fluid> = {
  sw: { key: 'sw', name: 'Sea water', at: '20 °C', rho: 1025, nu: 1.05, pv: 2.3, K: 2.34 },
  fw: { key: 'fw', name: 'Fresh water', at: '20 °C', rho: 998, nu: 1.0, pv: 2.34, K: 2.2 },
  hfo: { key: 'hfo', name: 'Heavy fuel oil (380 cSt grade)', at: '50 °C', rho: 970, nu: 380, pv: 0.1, K: 1.6 },
  mdo: { key: 'mdo', name: 'Marine diesel / gas oil', at: '40 °C', rho: 860, nu: 4.5, pv: 0.5, K: 1.5 },
  lo: { key: 'lo', name: 'System lube oil (SAE 30)', at: '45 °C', rho: 885, nu: 80, pv: 0.01, K: 1.6 },
  hyd: { key: 'hyd', name: 'Hydraulic oil (ISO VG 46)', at: '40 °C', rho: 870, nu: 46, pv: 0.01, K: 1.6 },
  sewage: { key: 'sewage', name: 'Sewage / grey water', at: '20 °C', rho: 1010, nu: 1.1, pv: 2.34, K: 2.2 },
};

/* ------------------------------------------------------------------ */
/* Pipe materials: absolute roughness (typical new pipe), density,      */
/* expansion and modulus. Typical handbook values — check maker data.   */
/* ------------------------------------------------------------------ */
export type MaterialKey = 'cs' | 'gi' | 'cuni' | 'ss' | 'grp' | 'cs-aged';
export interface PipeMaterial { key: MaterialKey; name: string; rough: number; dens: number; alpha: number; E: number }
/** rough mm · dens kg/m³ · alpha 1/K (×1e-6) · E GPa */
export const MATERIALS: Record<MaterialKey, PipeMaterial> = {
  cs: { key: 'cs', name: 'Carbon steel, new', rough: 0.045, dens: 7850, alpha: 11.7, E: 200 },
  gi: { key: 'gi', name: 'Galvanised steel', rough: 0.15, dens: 7850, alpha: 11.7, E: 200 },
  cuni: { key: 'cuni', name: 'Copper-nickel 90/10', rough: 0.0015, dens: 8900, alpha: 17.1, E: 135 },
  ss: { key: 'ss', name: 'Stainless steel 316L', rough: 0.015, dens: 8000, alpha: 16.0, E: 193 },
  grp: { key: 'grp', name: 'GRP (glass-reinforced epoxy)', rough: 0.01, dens: 1900, alpha: 20, E: 12 },
  'cs-aged': { key: 'cs-aged', name: 'Carbon steel, in service (corroded)', rough: 0.5, dens: 7850, alpha: 11.7, E: 200 },
};

/* ------------------------------------------------------------------ */
/* Fittings: equivalent length L/D, K = (L/D)·f_T (two-K style method). */
/* Typical published values; manufacturer data governs.                 */
/* ------------------------------------------------------------------ */
export interface Fitting { key: string; label: string; LD?: number; K?: number; short: string }
export const FITTINGS: Fitting[] = [
  { key: 'el90', label: '90° elbow, long radius', short: '90° LR', LD: 20 },
  { key: 'el90s', label: '90° elbow, standard', short: '90° std', LD: 30 },
  { key: 'el45', label: '45° elbow', short: '45°', LD: 16 },
  { key: 'teeR', label: 'Tee, flow through run', short: 'Tee run', LD: 20 },
  { key: 'teeB', label: 'Tee, flow through branch', short: 'Tee br.', LD: 60 },
  { key: 'gate', label: 'Gate valve, open', short: 'Gate', LD: 8 },
  { key: 'ball', label: 'Ball valve, full bore', short: 'Ball', LD: 3 },
  { key: 'bfly', label: 'Butterfly valve, open', short: 'B/fly', LD: 45 },
  { key: 'globe', label: 'Globe / screw-down valve', short: 'Globe', LD: 340 },
  { key: 'check', label: 'Swing check (non-return) valve', short: 'NRV', LD: 100 },
  { key: 'strainer', label: 'Strainer / filter, clean', short: 'Strainer', K: 2.0 },
  { key: 'entry', label: 'Pipe entrance from tank', short: 'Entry', K: 0.5 },
  { key: 'exit', label: 'Pipe exit into tank / overboard', short: 'Exit', K: 1.0 },
];

/* ------------------------------------------------------------------ */
/* IEC standard motor ratings, kW                                       */
/* ------------------------------------------------------------------ */
export const MOTORS = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250, 315, 355, 400, 450, 500];

/* ------------------------------------------------------------------ */
/* ISO 14726:2008 identification colours (hex = screen approximation of */
/* the RAL reference). Same table as ValveLine.                         */
/* ------------------------------------------------------------------ */
export const ISO_COLOURS = {
  BK: { name: 'Black', ral: '9005', hex: '#0A0A0D' }, BU: { name: 'Blue', ral: '5015', hex: '#2271B3' },
  BN: { name: 'Brown', ral: '8001', hex: '#9D622B' }, GN: { name: 'Green', ral: '6018', hex: '#57A639' },
  GY: { name: 'Grey', ral: '7001', hex: '#8F999F' }, OG: { name: 'Orange', ral: '2003', hex: '#FF7514' },
  RD: { name: 'Red', ral: '3000', hex: '#AF2B1E' }, VT: { name: 'Violet', ral: '4001', hex: '#8A5A83' },
  WH: { name: 'White', ral: '9010', hex: '#F1ECE1' }, YE: { name: 'Yellow', ral: '1021', hex: '#F3DA0B' },
} as const;
export type IsoCode = keyof typeof ISO_COLOURS;
