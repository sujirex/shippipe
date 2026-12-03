/** Every ShipPipe page in one place: the sidebar, search and home page read this. */
import { SYSTEMS } from '../lib/systems';

export interface Tool { key: string; title: string; href: string; section: string; keywords?: string; desc: string }

export const SECTIONS = ['Sea water systems', 'Fuel & oil systems', 'Water, air & sewage', 'Calculators', 'Reference'] as const;
const GROUP: Record<string, (typeof SECTIONS)[number]> = {
  ballast: 'Sea water systems', bilge: 'Sea water systems', 'fire-main': 'Sea water systems', 'cooling-sw': 'Sea water systems',
  hfo: 'Fuel & oil systems', mdo: 'Fuel & oil systems', 'lube-oil': 'Fuel & oil systems', hydraulic: 'Fuel & oil systems',
  'fresh-water': 'Water, air & sewage', 'cooling-fw': 'Water, air & sewage', 'compressed-air': 'Water, air & sewage', sewage: 'Water, air & sewage',
};

export const TOOLS: Tool[] = [
  ...SYSTEMS.map((s) => ({ key: `sys-${s.slug}`, title: s.name, href: `/systems/${s.slug}/`, section: GROUP[s.slug], keywords: `${s.key} system ${s.short}`, desc: s.summary })),
  { key: 'pipe-sizing', title: 'Pipe Sizing', href: '/tools/pipe-sizing/', section: 'Calculators', keywords: 'diameter bore velocity schedule weight', desc: 'Flow and velocity to a standard ASME B36.10M size, with weight and contents per metre.' },
  { key: 'pressure-drop', title: 'Pressure Drop', href: '/tools/pressure-drop/', section: 'Calculators', keywords: 'darcy colebrook friction fittings k value', desc: 'Darcy–Weisbach with Colebrook friction, fittings by equivalent length and equipment losses.' },
  { key: 'pump-power', title: 'Pump Head & Power', href: '/tools/pump-power/', section: 'Calculators', keywords: 'motor kw system curve duty point', desc: 'Total head, shaft power, IEC motor and the duty point on the system curve.' },
  { key: 'npsh', title: 'NPSH Available', href: '/tools/npsh/', section: 'Calculators', keywords: 'cavitation suction lift vapour pressure', desc: 'Suction-side check of NPSH available against the pump’s NPSHr with margin.' },
  { key: 'wall-thickness', title: 'Wall Thickness', href: '/tools/wall-thickness/', section: 'Calculators', keywords: 'asme b31.3 schedule mawp pressure design', desc: 'ASME B31.3 pressure design wall, allowances and the lightest adequate schedule.' },
  { key: 'thermal-expansion', title: 'Thermal Expansion', href: '/tools/thermal-expansion/', section: 'Calculators', keywords: 'anchor force loop bellows growth', desc: 'Growth between anchors, restrained force and the L-bend leg that absorbs it.' },
  { key: 'water-hammer', title: 'Water Hammer', href: '/tools/water-hammer/', section: 'Calculators', keywords: 'surge joukowsky wave speed valve closing', desc: 'Wave speed, Joukowsky surge and safe valve closing time.' },
  { key: 'compressed-air', title: 'Compressed Air Line', href: '/tools/compressed-air/', section: 'Calculators', keywords: 'starting air control air isothermal', desc: 'Isothermal pressure drop and velocity for starting, control and service air.' },
  { key: 'bilge-main', title: 'Bilge Main & Pump', href: '/tools/bilge-main/', section: 'Calculators', keywords: 'solas rule 25 1.68 capacity', desc: 'Rule bore of the main bilge line and minimum bilge pump capacity.' },
  { key: 'pipe-class', title: 'Piping Class', href: '/tools/pipe-class/', section: 'Calculators', keywords: 'iacs ur p2 class i ii iii hydro test radiography', desc: 'Class I, II or III to IACS UR P2 from medium, pressure and temperature, with test pressure and radiography.' },
  { key: 'project', title: 'Project Overview', href: '/project/', section: 'Reference', keywords: 'dashboard all systems summary bom export', desc: 'All twelve systems side by side, with totals, charts and a combined BOM.' },
  { key: 'guide', title: 'Reference Guide', href: '/guide/', section: 'Reference', keywords: 'velocity table materials iso 14726 colours schedules fittings', desc: 'Velocity bands, materials, pipe colours, schedules, fittings and fluid data.' },
];

export const toolsBySection = () => SECTIONS.map((s) => ({ section: s, tools: TOOLS.filter((t) => t.section === s) }));
