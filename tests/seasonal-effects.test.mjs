import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const virtual = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;

const compile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;

const fxSource = await readFile(
  new URL('../src/lib/seasonal-effects.ts', import.meta.url),
  'utf8',
);
const { isEasterEggSeason, createBurstParticles } = await import(
  virtual(compile(fxSource))
);

test('isEasterEggSeason activates only winter, halloween, valentine, and easter', () => {
  for (const active of ['winter', 'halloween', 'valentine', 'easter']) {
    assert.equal(isEasterEggSeason(active), true);
  }
  for (const inactive of ['normal', 'birthday']) {
    assert.equal(isEasterEggSeason(inactive), false);
  }
});

test('createBurstParticles produces bounded deterministic trajectories per season', () => {
  for (const kind of ['winter', 'valentine', 'easter']) {
    const particles = createBurstParticles(kind, 1, 3);
    assert.equal(particles.length, 3);
    assert.ok(particles.every((p) => p.dy < 0 && p.color.startsWith('#')));
  }
  assert.equal(createBurstParticles('winter', 0, 99).length, 4);
  assert.equal(createBurstParticles('easter', 0, -2).length, 1);
});
