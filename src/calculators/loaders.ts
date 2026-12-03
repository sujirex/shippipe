/** Browser side: a page downloads only the module that holds its spec. */
import type { CalculatorSpec } from './types';

const tool = (name: string) => () => import('./tools').then((m) => (m as unknown as Record<string, CalculatorSpec>)[name]);
const sys = (slug: string) => () => import('./systems').then((m) => m.systemSpecs.find((s) => s.slug === slug)!);

export const loaders: Record<string, () => Promise<CalculatorSpec>> = {
  'pipe-sizing': tool('sizingSpec'), 'pressure-drop': tool('dropSpec'), 'pump-power': tool('pumpSpec'), npsh: tool('npshSpec'),
  'wall-thickness': tool('wallSpec'), 'thermal-expansion': tool('expansionSpec'), 'water-hammer': tool('hammerSpec'),
  'compressed-air': tool('airSpec'), 'bilge-main': tool('bilgeSpec'), 'pipe-class': tool('classSpec'),
  ...Object.fromEntries(['ballast', 'bilge', 'hfo', 'mdo', 'fire-main', 'fresh-water', 'cooling-sw', 'cooling-fw', 'lube-oil', 'hydraulic', 'compressed-air', 'sewage'].map((k) => [`sys-${k}`, sys(k)])),
};
