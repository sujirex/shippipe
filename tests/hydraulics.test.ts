import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colebrook, friction, frictionT, line, pump, requiredId, selectPipe, velocity, waterVapour, npsh, wallB313, mawpB313, expansion, hammer, airLine, bilgeRule, pipeMass, nextMotor } from '../src/lib/hydraulics.ts';
import { SYSTEMS } from '../src/lib/systems.ts';
import { BOM } from '../src/lib/bom-data.ts';
import { SPECS } from '../src/calculators/index.ts';

const near = (a: number, b: number, rel = 1e-3, msg = '') => assert.ok(Math.abs(a - b) <= rel * Math.max(1e-12, Math.abs(b)), `${msg} ${a} vs ${b}`);

test('Colebrook matches the Haaland approximation within 2 %', () => {
  for (const [Re, eD] of [[1e4, 1e-4], [1e5, 1e-3], [1e6, 1e-5], [5e5, 0.01]]) {
    const h = (-1.8 * Math.log10((eD / 3.7) ** 1.11 + 6.9 / Re)) ** -2;
    near(colebrook(Re, eD), h, 0.02, `Re ${Re}`);
  }
  near(friction(1000, 1e-3).f, 0.064); assert.equal(friction(3000, 1e-3).regime, 'transitional');
  near(frictionT(0.045 / 102.26), 0.0162, 0.02, 'f_T for 4" SCH 40 steel (Crane lists 0.017 with older roughness)');
});

test('pipe selection gives the smallest bore at or under the velocity', () => {
  const req = requiredId(150, 2.0); near(req, 162.9, 1e-3);
  const p = selectPipe(req, 'SCH 40')!; assert.equal(p.dn, 200); near(p.id, 202.74, 1e-6);
  assert.ok(velocity(150, p.id) <= 2.0);
  assert.equal(selectPipe(2000, 'SCH 40'), null);
  near(pipeMass(114.3, 6.02), 16.08, 2e-3, 'DN100 SCH40 kg/m');
});

test('line loss = Darcy pipe loss + K·v²/2g fittings + equipment', () => {
  const r = line({ Q: 100, id: 102.26, L: 50, rho: 1025, nu: 1.05, rough: 0.045, fittings: { el90: 4, check: 1 }, equipBar: 0.2 });
  const hv = r.v ** 2 / (2 * 9.80665);
  near(r.hfPipe, r.f * (50 / 0.10226) * hv, 1e-9);
  near(r.Kfit, (4 * 20 + 100) * r.fT, 1e-9);
  near(r.hfEquip, 0.2e5 / (1025 * 9.80665), 1e-9);
  near(r.dp, (r.hf * 1025 * 9.80665) / 1e5, 1e-9);
});

test('pump power and IEC motor', () => {
  const p = pump({ Q: 100, rho: 1000, Hs: 10, hf: 5, pOut: 1, margin: 10, etaP: 0.7, etaM: 0.92, motorMargin: 10 });
  near(p.Hp, 1e5 / (1000 * 9.80665), 1e-9);
  near(p.H, (15 + p.Hp) * 1.1, 1e-9);
  near(p.Phyd, 1000 * 9.80665 * (100 / 3600) * p.H / 1000, 1e-9);
  assert.equal(nextMotor(7.6), 11); assert.equal(nextMotor(0.1), 0.37);
});

test('water vapour pressure and NPSH', () => {
  near(waterVapour(20), 2.339, 0.01); near(waterVapour(100), 101.3, 0.01);
  const n = npsh({ pSurfAbs: 101.325, zs: 2, hfs: 0.5, pv: 2.34, rho: 1000, npshr: 3, margin: 1 });
  near(n.npsha, 101325 / 9806.65 + 2 - 0.5 - 2340 / 9806.65, 1e-9); assert.ok(n.ok);
});

test('ASME B31.3 wall thickness and MAWP are inverse', () => {
  const w = wallB313({ P: 40, od: 114.3, S: 138, E: 1, W: 1, Y: 0.4, c: 1, mill: 12.5 });
  near(w.t, (4 * 114.3) / (2 * (138 + 4 * 0.4)), 1e-9);
  const P = mawpB313({ od: 114.3, S: 138, E: 1, W: 1, Y: 0.4, c: 1, mill: 12.5, wall: w.tNom });
  near(P, 40, 1e-9);
});

test('expansion, water hammer, compressed air, bilge rule', () => {
  const e = expansion({ L: 30, dT: 60, alpha: 11.7, E: 200, od: 114.3, wall: 6.02, Sa: 150 });
  near(e.dL, 21.06, 1e-3); near(e.sigma, 140.4, 1e-3);
  const h = hammer({ L: 100, v: 2, rho: 1000, K: 2.2, id: 102.26, wall: 6.02, E: 200, tc: 0.05, pOp: 5 });
  assert.ok(h.a > 1200 && h.a < 1400, `wave speed ${h.a}`); assert.ok(h.fast); near(h.dp, 1000 * h.a * 2 / 1e5, 1e-9);
  const slow = hammer({ L: 100, v: 2, rho: 1000, K: 2.2, id: 102.26, wall: 6.02, E: 200, tc: 10, pOp: 5 });
  assert.ok(!slow.fast && slow.dp < h.dp);
  const a = airLine({ fad: 300, p1: 7, T: 20, L: 100, id: 52.5, rough: 0.045 });
  assert.ok(a.dp > 0 && a.dp < 1, `air drop ${a.dp}`); assert.ok(a.v1 > 3 && a.v1 < 10);
  const b = bilgeRule(120, 20, 10); near(b.d, 25 + 1.68 * Math.sqrt(120 * 30), 1e-12); near(b.Q, 5.75e-3 * b.d ** 2, 1e-12);
});

test('every system has data, a BOM and a working spec with defaults', () => {
  assert.equal(SYSTEMS.length, 12);
  for (const s of SYSTEMS) {
    assert.ok(BOM[s.key]?.length, `BOM for ${s.key}`);
    assert.ok(s.vMin < s.vRec && s.vRec < s.vMax, `velocity band ${s.slug}`);
  }
  for (const spec of SPECS) {
    const d = Object.fromEntries(spec.inputs.map((i) => [i.id, i.default]));
    const r = spec.compute(d);
    assert.ok(!('error' in r), `${spec.key}: ${'error' in r ? r.error : ''}`);
    if (!('error' in r)) {
      assert.ok(r.values.length <= spec.valueCount, `${spec.key} value slots`);
      assert.ok(r.steps.length <= spec.stepCount, `${spec.key} step slots`);
      assert.ok(spec.diagram!(d, r).startsWith('<svg'), `${spec.key} diagram`);
      assert.ok(!/NaN|Infinity/.test(spec.diagram!(d, r)), `${spec.key} diagram numbers`);
    }
  }
});
