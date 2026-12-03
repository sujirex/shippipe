/**
 * Classes of piping systems, IACS UR P2 Table 1 (Rev.3, 2023). Pressure piping is divided into Class I, II
 * and III "for the purpose of testing, the type of joint to be adopted, heat treatment and welding
 * procedure". Class II and III need BOTH limits met; Class I is triggered by EITHER.
 * Pressures here are design gauge pressures in bar (1.6 MPa = 16 bar), temperatures design °C.
 * Individual class societies add notes and exceptions — the society's own rules govern.
 */
export type Medium = 'other' | 'fuel' | 'steam' | 'thermal' | 'hazardous' | 'toxic' | 'cargo-oil' | 'open-ended';

export interface Limits { p1: number; t1: number; p3: number; t3: number }   // Class I if P > p1 or T > t1; Class III if P ≤ p3 and T ≤ t3

export const MEDIA: { key: Medium; label: string; sub: string; limits?: Limits }[] = [
  { key: 'other', label: 'Other media', sub: 'Water, sea water, air, gases, non-flammable hydraulic oil', limits: { p1: 40, t1: 300, p3: 16, t3: 200 } },
  { key: 'fuel', label: 'Fuel, lube & flammable hydraulic oil', sub: 'HFO, MDO, lubricating oil, mineral hydraulic oil', limits: { p1: 16, t1: 150, p3: 7, t3: 60 } },
  { key: 'steam', label: 'Steam', sub: 'Saturated and superheated', limits: { p1: 16, t1: 300, p3: 7, t3: 170 } },
  { key: 'thermal', label: 'Thermal oil', sub: 'Heat-transfer oil circuits', limits: { p1: 16, t1: 300, p3: 7, t3: 150 } },
  { key: 'hazardous', label: 'Flammable above flash point / LG', sub: 'Heated above flash point, flash point below 60 °C, liquefied gas' },
  { key: 'toxic', label: 'Toxic or corrosive media', sub: 'Class II never allowed for toxic media' },
  { key: 'cargo-oil', label: 'Cargo oil', sub: 'Cargo oil piping of oil tankers' },
  { key: 'open-ended', label: 'Open-ended piping', sub: 'Drains, overflows, vents, boiler waste steam' },
];

export type PipeClass = 'I' | 'II' | 'III';
export interface ClassResult {
  cls: PipeClass; why: string; limits?: Limits;
  /** hydrostatic test pressure in the shop, bar (null when the rule does not call for one) */
  testBar: number | null; testWhy: string;
  radiography: string; joints: string; material: string;
}

export function classify(medium: Medium, p: number, t: number, safeguards = false): ClassResult {
  const m = MEDIA.find((x) => x.key === medium)!;
  let cls: PipeClass, why: string;
  if (medium === 'toxic') { cls = 'I'; why = 'Toxic or corrosive media: Class I. With special safeguards a corrosive (not toxic) medium may be Class II.'; }
  else if (medium === 'hazardous') { cls = safeguards ? 'II' : 'I'; why = safeguards ? 'Flammable medium above its flash point / liquefied gas with special safeguards: Class II.' : 'Flammable medium above its flash point / liquefied gas without special safeguards: Class I.'; }
  else if (medium === 'cargo-oil') { cls = 'III'; why = 'Cargo oil pipes belong to Class III (UR P2 Table 1, note 3).'; }
  else if (medium === 'open-ended') { cls = 'III'; why = 'Open-ended pipes (drains, overflows, vents, boiler waste steam) may be Class III whatever the medium.'; }
  else {
    const L = m.limits!;
    if (p > L.p1 || t > L.t1) { cls = 'I'; why = `${p > L.p1 ? `P ${p} bar > ${L.p1}` : ''}${p > L.p1 && t > L.t1 ? ' and ' : ''}${t > L.t1 ? `T ${t} °C > ${L.t1}` : ''}: either limit exceeded → Class I.`; }
    else if (p <= L.p3 && t <= L.t3) { cls = 'III'; why = `P ${p} ≤ ${L.p3} bar and T ${t} ≤ ${L.t3} °C: both within Class III.`; }
    else { cls = 'II'; why = `Between the limits: not Class I (P ≤ ${L.p1} bar and T ≤ ${L.t1} °C), not Class III (${p > L.p3 ? `P > ${L.p3} bar` : `T > ${L.t3} °C`}).`; }
  }
  // hydrostatic test (UR P2.8.1): Class I and II pipes, and steam, feed water, compressed air and fuel oil pipes above 3.5 bar
  const testedMedium = medium === 'steam' || medium === 'fuel';
  const tested = cls !== 'III' || (testedMedium && p > 3.5);
  let testBar: number | null = null, testWhy = 'No shop hydrostatic test required by UR P2.8.1 for this class and medium; system tests on board still apply.';
  if (tested) {
    testBar = 1.5 * p;
    testWhy = `P_H = 1.5·P = 1.5·${p} = ${(1.5 * p).toFixed(1)} bar, after manufacture and before insulation or coating.`;
    if (t > 300) testWhy += ' Above 300 °C the society scales it by the ratio of allowable stresses at 100 °C and design temperature, not more than 2·P.';
  }
  const radiography = cls === 'I' ? 'Butt welds: 100 % radiography for outside diameter over 75 mm.'
    : cls === 'II' ? 'Butt welds: at least 10 % random radiography for outside diameter over 100 mm.'
    : 'No radiography required by UR P2 for Class III.';
  const joints = cls === 'III' ? 'Joint types (butt, slip-on sleeve, socket, threaded, mechanical) within the society\'s size and service limits (UR P2.5–P2.7).'
    : 'Welded joints to an approved procedure by qualified welders, with consumables to the society\'s rules; other joint types only within the society\'s limits.';
  const material = cls === 'III' ? 'Steel to the society\'s rules. Ordinary cast iron not above 220 °C or where pressure shock or vibration occurs.'
    : 'Seamless drawn steel, or welded pipe the society accepts as equivalent to seamless; copper pipe seamless.';
  return { cls, why, limits: m.limits, testBar, testWhy, radiography, joints, material };
}
