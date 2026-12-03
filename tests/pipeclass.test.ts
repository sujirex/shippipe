import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../src/lib/pipeclass.ts';
import { classSpec } from '../src/calculators/tools.ts';

test('other media (water, air): I above 40 bar or 300 °C, III up to 16 bar and 200 °C', () => {
  assert.equal(classify('other', 10, 40).cls, 'III');          // sea water main
  assert.equal(classify('other', 16, 200).cls, 'III');         // on the limit is still III
  assert.equal(classify('other', 16.5, 40).cls, 'II');
  assert.equal(classify('other', 10, 210).cls, 'II');
  assert.equal(classify('other', 30, 40).cls, 'II');           // starting air at 30 bar
  assert.equal(classify('other', 41, 40).cls, 'I');
  assert.equal(classify('other', 5, 301).cls, 'I');
});

test('fuel, lube and flammable hydraulic oil: I above 16 bar or 150 °C, III up to 7 bar and 60 °C', () => {
  assert.equal(classify('fuel', 5, 50).cls, 'III');            // MDO transfer
  assert.equal(classify('fuel', 7, 98).cls, 'II');             // HFO transfer, heated
  assert.equal(classify('fuel', 10, 140).cls, 'II');           // HFO supply
  assert.equal(classify('fuel', 8, 155).cls, 'I');             // HFO booster after heater
  assert.equal(classify('fuel', 210, 45).cls, 'I');            // hydraulic power pack
});

test('steam and thermal oil', () => {
  assert.equal(classify('steam', 7, 170).cls, 'III');
  assert.equal(classify('steam', 7, 171).cls, 'II');
  assert.equal(classify('steam', 17, 200).cls, 'I');
  assert.equal(classify('thermal', 6, 150).cls, 'III');
  assert.equal(classify('thermal', 6, 160).cls, 'II');
  assert.equal(classify('thermal', 6, 310).cls, 'I');
});

test('classes fixed by the medium', () => {
  assert.equal(classify('toxic', 1, 20).cls, 'I');
  assert.equal(classify('toxic', 1, 20, true).cls, 'I');      // toxic: never Class II
  assert.equal(classify('hazardous', 2, 20).cls, 'I');
  assert.equal(classify('hazardous', 2, 20, true).cls, 'II');
  assert.equal(classify('cargo-oil', 10, 60).cls, 'III');
  assert.equal(classify('open-ended', 0, 400).cls, 'III');
});

test('hydro test (UR P2.8.1) and radiography', () => {
  assert.equal(classify('other', 30, 40).testBar, 45);          // Class II: 1.5 P
  assert.equal(classify('other', 10, 40).testBar, null);        // Class III water: not required in the shop
  assert.equal(classify('fuel', 5, 50).testBar, 7.5);           // Class III fuel above 3.5 bar: tested
  assert.equal(classify('fuel', 3, 50).testBar, null);
  assert.match(classify('other', 41, 40).radiography, /100 %.*75 mm/);
  assert.match(classify('other', 30, 40).radiography, /10 %.*100 mm/);
});

test('calculator spec: result, steps and diagram', () => {
  const r = classSpec.compute({ medium: 'fuel', P: 10, T: 140, safe: false });
  assert.ok(!('error' in r)); if ('error' in r) return;
  assert.equal(r.hero.value, 'II'); assert.equal(r.side!.value, '15.0');
  assert.ok(r.steps.length <= classSpec.stepCount && r.values.length <= classSpec.valueCount);
  assert.match(classSpec.diagram!({ medium: 'fuel', P: 10, T: 140 }, r), /Class II/);
  assert.ok('error' in classSpec.compute({ medium: 'other', P: null, T: 20 }));
});
