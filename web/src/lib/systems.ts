/** The 12 shipboard piping systems: defaults, design velocity bands, materials, colours and schematic. */
import type { FluidKey, MaterialKey, IsoCode, Schedule } from './data';

export type PumpKind = 'centrifugal' | 'gear' | 'compressor';
export interface SystemDef {
  key: string;            // BOM key (v1 name)
  slug: string;
  name: string;
  short: string;
  fluid: FluidKey | 'air';
  vMin: number; vMax: number; vRec: number;
  pump: PumpKind;
  pumpType: string; drive: string; pumpNote: string;
  material: MaterialKey; materialText: string; standard: string; materialNote: string;
  colour: { main: IsoCode; band?: IsoCode; medium: string } | null;
  defaults: { Q: number; L: number; Hs: number; pOut: number; P: number; zs: number; Ls: number; equip: number };
  fittings: Record<string, number>;
  /** schematic: left → right blocks; 'pump' draws main + standby pumps */
  flow: string[];
  summary: string;
  rules: string[];
}

const F = (o: Record<string, number>) => o;

export const SYSTEMS: SystemDef[] = [
  {
    key: 'Ballast', slug: 'ballast', name: 'Ballast', short: 'Ballast', fluid: 'sw', vMin: 1.5, vMax: 3.0, vRec: 2.0,
    pump: 'centrifugal', pumpType: 'Centrifugal, self-priming', drive: 'Electric motor', pumpNote: 'Main and standby units of the same size; the ballast water treatment system adds its own pressure loss.',
    material: 'cs', materialText: 'Carbon steel, epoxy-lined or hot-dip galvanised', standard: 'ASTM A53 / IS 1239', materialNote: 'Galvanised is acceptable for smaller sizes.',
    colour: { main: 'GN', band: 'VT', medium: 'Ballast water' },
    defaults: { Q: 150, L: 80, Hs: 12, pOut: 0, P: 6, zs: 2, Ls: 8, equip: 0.5 },
    fittings: F({ entry: 1, strainer: 1, el90: 10, teeR: 4, bfly: 4, gate: 2, check: 1, exit: 1 }),
    flow: ['Sea chest', 'Strainer', 'pump', 'BWTS', 'Manifold', 'Ballast tanks'],
    summary: 'Sea chest to ballast tanks through the pumps, ballast water treatment and the valve manifold.',
    rules: ['Ballast water treatment per the BWM Convention (D-2 standard).', 'Ballast and fuel oil systems must stay separate (MARPOL Annex I).'],
  },
  {
    key: 'Bilge', slug: 'bilge', name: 'Bilge', short: 'Bilge', fluid: 'sw', vMin: 1.0, vMax: 2.5, vRec: 1.8,
    pump: 'centrifugal', pumpType: 'Centrifugal, self-priming', drive: 'Electric motor', pumpNote: 'Must handle small solids; an emergency bilge suction is taken from the largest sea-water pump.',
    material: 'gi', materialText: 'Galvanised steel', standard: 'IS 1239 / BS 1387', materialNote: 'GRP is acceptable outside machinery spaces where class allows.',
    colour: null,
    defaults: { Q: 60, L: 70, Hs: 8, pOut: 0, P: 6, zs: -2, Ls: 25, equip: 0 },
    fittings: F({ strainer: 1, el90: 8, teeB: 3, globe: 2, check: 2, exit: 1 }),
    flow: ['Bilge wells', 'Strum box', 'Mud box', 'pump', 'OWS 15 ppm', 'Overboard'],
    summary: 'Bilge wells through strum and mud boxes to the bilge pumps, then the 15 ppm oily water separator.',
    rules: ['Main bilge line bore d = 25 + 1.68·√(L(B+D)) mm and pump capacity Q = 5.75·10⁻³·d² m³/h (SOLAS II-1 / class, cargo ships).', 'Oily bilge water discharged through a 15 ppm separator (MARPOL Annex I).'],
  },
  {
    key: 'Fuel Oil HFO', slug: 'hfo', name: 'Fuel oil — HFO', short: 'HFO', fluid: 'hfo', vMin: 0.5, vMax: 1.0, vRec: 0.8,
    pump: 'gear', pumpType: 'Gear pump (positive displacement)', drive: 'Electric motor, VFD', pumpNote: 'Heated pump body and trace-heated suction; a relief valve protects the pump.',
    material: 'cs', materialText: 'Seamless carbon steel', standard: 'ASTM A106 Gr. B', materialNote: 'Flanged joints only in machinery spaces; screened or jacketed where required.',
    colour: { main: 'BN', band: 'BK', medium: 'Heavy fuel oil' },
    defaults: { Q: 6, L: 40, Hs: 6, pOut: 4, P: 10, zs: 1.5, Ls: 6, equip: 0.8 },
    fittings: F({ entry: 1, strainer: 2, el90: 10, teeR: 4, globe: 2, ball: 2, check: 1 }),
    flow: ['Settling tank', 'pump', 'Purifier', 'Service tank', 'Heater', 'Engine'],
    summary: 'Settling tank to the purifiers and service tank, then booster heating to injection viscosity.',
    rules: ['Quick-closing valves on tank outlets, closable from outside the space (SOLAS II-2).', 'Fuel lines kept clear of hot surfaces and electrical equipment (SOLAS II-2 Reg. 4).'],
  },
  {
    key: 'Fuel Oil MDO', slug: 'mdo', name: 'Fuel oil — MDO / MGO', short: 'MDO', fluid: 'mdo', vMin: 0.8, vMax: 1.5, vRec: 1.2,
    pump: 'gear', pumpType: 'Gear pump (positive displacement)', drive: 'Electric motor', pumpNote: 'Low viscosity: check pump slip and cooling of the return oil.',
    material: 'cs', materialText: 'Seamless carbon steel', standard: 'ASTM A106 Gr. B', materialNote: 'Flanged joints only in machinery spaces.',
    colour: { main: 'BN', band: 'YE', medium: 'Marine diesel oil' },
    defaults: { Q: 4, L: 35, Hs: 5, pOut: 3, P: 10, zs: 1.5, Ls: 5, equip: 0.5 },
    fittings: F({ entry: 1, strainer: 1, el90: 8, teeR: 3, ball: 3, check: 1 }),
    flow: ['Storage tank', 'pump', 'Filter', 'Service tank', 'Cooler', 'Engine / DG'],
    summary: 'Storage to service tank and on to the engines and generators, with a duplex fine filter.',
    rules: ['Quick-closing valves on tank outlets (SOLAS II-2).', 'MGO used in emission control areas — keep the change-over valves accessible.'],
  },
  {
    key: 'Fire & GS', slug: 'fire-main', name: 'Fire main & general service', short: 'Fire & GS', fluid: 'sw', vMin: 3.0, vMax: 5.0, vRec: 4.0,
    pump: 'centrifugal', pumpType: 'Centrifugal, single stage', drive: 'Electric motor (emergency pump: diesel)', pumpNote: 'Hydrant pressure is the governing check: set the outlet pressure to the required hydrant pressure.',
    material: 'gi', materialText: 'Galvanised steel or epoxy-coated carbon steel', standard: 'IS 1239 / ASTM A53', materialNote: 'Fire main hydro-tested to 1.5 × working pressure; no materials readily rendered ineffective by heat.',
    colour: { main: 'RD', band: 'GN', medium: 'Fire-fighting water' },
    defaults: { Q: 72, L: 120, Hs: 18, pOut: 2.7, P: 10, zs: 2, Ls: 6, equip: 0 },
    fittings: F({ entry: 1, strainer: 1, el90: 14, teeR: 8, gate: 4, globe: 1, check: 1 }),
    flow: ['Sea chest', 'Strainer', 'pump', 'Fire main', 'Hydrants', 'Int. shore conn.'],
    summary: 'Sea chest to the fire main ring and hydrants on each deck, with the international shore connection.',
    rules: ['Cargo ships: at least 0.27 N/mm² at the hydrants from 6,000 GT, 0.25 N/mm² below (SOLAS II-2 Reg. 10).', 'Emergency fire pump independent of the main fire pump space.'],
  },
  {
    key: 'Fresh Water', slug: 'fresh-water', name: 'Fresh water', short: 'Fresh water', fluid: 'fw', vMin: 1.0, vMax: 2.5, vRec: 1.8,
    pump: 'centrifugal', pumpType: 'Centrifugal, hydrophore set', drive: 'Electric motor', pumpNote: 'The hydrophore tank keeps 2.5–4 bar at the outlets; size for the cut-in pressure.',
    material: 'cuni', materialText: 'Copper-nickel 90/10 or stainless steel 316L', standard: 'EEMUA 144 / ASTM A312', materialNote: 'No galvanised pipe on potable water. Cu-Ni uses its own size series — check bores against the maker\'s table.',
    colour: { main: 'BU', medium: 'Fresh water' },
    defaults: { Q: 6, L: 90, Hs: 22, pOut: 2.5, P: 6, zs: 0.5, Ls: 4, equip: 0.3 },
    fittings: F({ entry: 1, el90: 16, teeR: 10, teeB: 4, ball: 6, check: 2 }),
    flow: ['FW tank', 'pump', 'Hydrophore', 'UV / mineraliser', 'Accommodation'],
    summary: 'Fresh water tanks to the hydrophore set, sterilisation and the accommodation outlets.',
    rules: ['Potable water kept separate from technical fresh water (ISO 15748).'],
  },
  {
    key: 'Cooling SW', slug: 'cooling-sw', name: 'Cooling — sea water', short: 'Cooling SW', fluid: 'sw', vMin: 1.5, vMax: 3.0, vRec: 2.0,
    pump: 'centrifugal', pumpType: 'Centrifugal, single stage', drive: 'Electric motor', pumpNote: 'Main and standby; a bronze or titanium impeller suits sea water.',
    material: 'cuni', materialText: 'Copper-nickel 90/10', standard: 'EEMUA 144 / ASTM B466', materialNote: 'Cu-Ni resists sea-water corrosion; keep velocity under about 3 m/s to avoid erosion.',
    colour: { main: 'GN', band: 'YE', medium: 'Cooling sea water' },
    defaults: { Q: 220, L: 50, Hs: 6, pOut: 0, P: 6, zs: 2.5, Ls: 6, equip: 0.6 },
    fittings: F({ entry: 1, strainer: 1, el90: 10, teeR: 2, bfly: 4, check: 1, exit: 1 }),
    flow: ['Sea chest', 'Strainer', 'pump', 'Central cooler', 'Overboard'],
    summary: 'Sea chest through the strainers and pumps to the central cooler and overboard.',
    rules: ['Two sea chests (high and low) for the cooling suction.'],
  },
  {
    key: 'Cooling FW', slug: 'cooling-fw', name: 'Cooling — fresh water (LT/HT)', short: 'Cooling FW', fluid: 'fw', vMin: 1.0, vMax: 2.5, vRec: 1.8,
    pump: 'centrifugal', pumpType: 'Centrifugal, single stage', drive: 'Electric motor', pumpNote: 'Closed circuit: static head cancels out; the pump overcomes friction and equipment losses only.',
    material: 'cs', materialText: 'Carbon steel', standard: 'ASTM A53', materialNote: 'Closed circuit with inhibitor treatment; carbon steel is acceptable.',
    colour: { main: 'BU', band: 'VT', medium: 'Cooling fresh water' },
    defaults: { Q: 180, L: 60, Hs: 0, pOut: 0, P: 6, zs: 6, Ls: 5, equip: 1.0 },
    fittings: F({ el90: 14, teeR: 6, teeB: 2, bfly: 6, check: 1 }),
    flow: ['Expansion tank', 'pump', 'Engine jackets', '3-way valve', 'Central cooler'],
    summary: 'Closed loop through the engines, the temperature control valve and the central cooler.',
    rules: ['Expansion tank sited above the highest point of the circuit.'],
  },
  {
    key: 'Lube Oil', slug: 'lube-oil', name: 'Lube oil', short: 'Lube oil', fluid: 'lo', vMin: 0.5, vMax: 1.5, vRec: 1.0,
    pump: 'gear', pumpType: 'Gear or screw pump', drive: 'Electric motor (attached pump on some engines)', pumpNote: 'Viscous oil: laminar flow is normal in lube-oil lines; size for cold-start viscosity too.',
    material: 'cs', materialText: 'Seamless carbon steel', standard: 'ASTM A106 Gr. B', materialNote: 'Pickled and flushed before service; drains at all low points.',
    colour: { main: 'OG', band: 'YE', medium: 'Engine lube oil' },
    defaults: { Q: 60, L: 30, Hs: 4, pOut: 4, P: 10, zs: -1.5, Ls: 3, equip: 1.2 },
    fittings: F({ entry: 1, strainer: 2, el90: 10, teeR: 4, bfly: 4, check: 1 }),
    flow: ['Sump tank', 'pump', 'Cooler', 'Auto filter', 'Main engine'],
    summary: 'Engine sump through the pumps, cooler and automatic filter to the main bearings.',
    rules: ['Low lube-oil pressure alarm and engine slow-down / shut-down.'],
  },
  {
    key: 'Hydraulic', slug: 'hydraulic', name: 'Hydraulic oil', short: 'Hydraulic', fluid: 'hyd', vMin: 2.0, vMax: 4.0, vRec: 3.0,
    pump: 'gear', pumpType: 'Gear, vane or axial-piston pump', drive: 'Electric motor (HPU)', pumpNote: 'Pressure line velocity shown here; suction lines are kept to 0.6–1.2 m/s and return lines to about 3 m/s.',
    material: 'ss', materialText: 'Seamless carbon steel or stainless 316L', standard: 'ASTM A106 / A312', materialNote: 'Use at least SCH 80 on high-pressure lines; flexible hose only at actuators.',
    colour: { main: 'OG', medium: 'Hydraulic oil (main colour only)' },
    defaults: { Q: 6, L: 40, Hs: 0, pOut: 160, P: 210, zs: 0.5, Ls: 1.5, equip: 3 },
    fittings: F({ el90: 10, teeR: 4, ball: 4, check: 2 }),
    flow: ['HPU tank', 'pump', 'HP filter', 'Valve block', 'Actuators'],
    summary: 'Hydraulic power unit to the directional valve block and the deck machinery or valve actuators.',
    rules: ['Relief valve set above working pressure on every pump.'],
  },
  {
    key: 'Compressed Air', slug: 'compressed-air', name: 'Compressed air', short: 'Air', fluid: 'air', vMin: 8, vMax: 20, vRec: 12,
    pump: 'compressor', pumpType: 'Reciprocating compressor', drive: 'Electric motor', pumpNote: 'Starting air at 30 bar; control and service air reduced to 7 bar and dried.',
    material: 'cs', materialText: 'Seamless carbon steel', standard: 'ASTM A106 Gr. B', materialNote: 'Starting air: SCH 80 minimum at 30 bar; drain legs at all low points.',
    colour: { main: 'GY', band: 'OG', medium: 'Compressed air, low pressure' },
    defaults: { Q: 180, L: 60, Hs: 0, pOut: 0, P: 30, zs: 0, Ls: 0, equip: 0 },
    fittings: F({ el90: 10, teeR: 4, ball: 4, check: 1 }),
    flow: ['Compressor', 'Receiver', 'Dryer', 'Reducing valve', 'Consumers'],
    summary: 'Compressors to the starting air receivers, and through a dryer and reducing station to control and service air.',
    rules: ['Starting air for at least 12 consecutive starts of a reversible main engine (class / SOLAS II-1).', 'Safety valve on every receiver; fusible plug where required.'],
  },
  {
    key: 'Sewage', slug: 'sewage', name: 'Sewage & grey water', short: 'Sewage', fluid: 'sewage', vMin: 0.6, vMax: 2.0, vRec: 1.2,
    pump: 'centrifugal', pumpType: 'Self-priming with macerator', drive: 'Electric motor', pumpNote: 'Gravity lines run at a fall of at least 1:50; vacuum systems are sized differently.',
    material: 'grp', materialText: 'GRP, PVC-U or galvanised steel', standard: 'ISO 8099 / MARPOL Annex IV', materialNote: 'Overboard valve with a locking device.',
    colour: { main: 'BK', band: 'YE', medium: 'Sewage, contaminated' },
    defaults: { Q: 8, L: 40, Hs: 5, pOut: 0, P: 6, zs: 0.5, Ls: 3, equip: 0.2 },
    fittings: F({ entry: 1, el90: 8, teeB: 2, ball: 3, check: 1, exit: 1 }),
    flow: ['Toilets / galley', 'Collection tank', 'pump', 'STP', 'Overboard / shore'],
    summary: 'Collection tank to the sewage treatment plant, with discharge overboard at sea or to shore in port.',
    rules: ['Treated discharge and holding requirements per MARPOL Annex IV; standard shore connection flange.'],
  },
];
export const systemBySlug = (s: string) => SYSTEMS.find((x) => x.slug === s);

/** Auto schedule by design pressure (a starting point; wall-thickness tool checks it) */
export function autoSchedule(P: number, slug: string): Schedule {
  if (slug === 'compressed-air' && P > 20) return 'SCH 80';
  if (slug === 'hydraulic' || P > 40) return P > 250 ? 'SCH 160' : 'SCH 80';
  return P <= 16 ? 'SCH 40' : 'SCH 80';
}
