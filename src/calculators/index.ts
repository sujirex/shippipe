/** All spec-driven pages — build time only. The browser uses ./loaders (code split). */
import type { CalculatorSpec } from './types';
import { toolSpecs } from './tools';
import { systemSpecs } from './systems';

export const SPECS: CalculatorSpec[] = [...systemSpecs, ...toolSpecs];
export { toolSpecs, systemSpecs };
