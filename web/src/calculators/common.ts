/** Shared inputs and helpers for ShipPipe calculators */
import type { InputSpec, Values } from './types';
import { PIPES, SCHEDULES, FLUIDS, MATERIALS, type Schedule, type FluidKey, type MaterialKey } from '../lib/data';
import { pipeByDn } from '../lib/hydraulics';

export const DN_OPTIONS = PIPES.map((p) => ({ value: String(p.dn), label: `DN${p.dn} · ${p.nps}`, sub: `OD ${p.od} mm` }));
export const SCH_OPTIONS = SCHEDULES.map((s) => ({ value: s, label: s }));
export const FLUID_OPTIONS = [
  ...Object.values(FLUIDS).map((x) => ({ value: x.key, label: x.name, sub: `${x.rho} kg/m³ · ${x.nu} cSt at ${x.at}` })),
  { value: 'custom', label: 'Other fluid…', sub: 'enter density and viscosity' },
];
export const MATERIAL_OPTIONS = Object.values(MATERIALS).map((m) => ({ value: m.key, label: m.name, sub: `roughness ${m.rough} mm` }));

export const dnInput = (def: number, callout?: 1 | 2 | 3 | 4 | 5 | 6, id = 'dn'): InputSpec =>
  ({ kind: 'select', id, label: 'Pipe size', default: String(def), options: DN_OPTIONS, callout });
export const schInput = (def: Schedule = 'SCH 40', id = 'sch'): InputSpec =>
  ({ kind: 'chips', id, label: 'Schedule (ASME B36.10M)', default: def, options: SCH_OPTIONS });
export const fluidInputs = (def: FluidKey = 'sw'): InputSpec[] => [
  { kind: 'select', id: 'fluid', label: 'Fluid', default: def, options: FLUID_OPTIONS },
  { kind: 'number', id: 'rho', label: 'Density ρ', unit: 'kg/m³', default: 1000, min: 1, step: 1, showIf: { id: 'fluid', in: ['custom'] } },
  { kind: 'number', id: 'nu', label: 'Kinematic viscosity ν', unit: 'cSt', default: 1, min: 0.01, step: 0.1, showIf: { id: 'fluid', in: ['custom'] } },
];
export const materialInput = (def: MaterialKey = 'cs'): InputSpec =>
  ({ kind: 'select', id: 'mat', label: 'Pipe material', default: def, options: MATERIAL_OPTIONS });

export function fluidOf(v: Values) {
  const k = String(v.fluid);
  if (k === 'custom') {
    const rho = typeof v.rho === 'number' ? v.rho : NaN, nu = typeof v.nu === 'number' ? v.nu : NaN;
    return { key: 'custom', name: 'Custom fluid', at: '', rho, nu, pv: 2.34, K: 2.2 };
  }
  return FLUIDS[(k in FLUIDS ? k : 'sw') as FluidKey];
}
export const materialOf = (v: Values) => MATERIALS[(String(v.mat) in MATERIALS ? String(v.mat) : 'cs') as MaterialKey];
export const schOf = (v: Values, id = 'sch'): Schedule => (SCHEDULES.includes(v[id] as Schedule) ? (v[id] as Schedule) : 'SCH 40');
export const pipeOfInput = (v: Values, dnId = 'dn', schId = 'sch') => pipeByDn(Number(v[dnId]), schOf(v, schId));
