import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';
import { selectBuildIcon } from '../scripts/select-build-icon.mjs';

const source = await readFile(
  new URL('../src/lib/logo-season.ts', import.meta.url),
  'utf8',
);
const code = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;
const { getLogoSeason } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
);

test('launcher and release calendar agree on every date of a leap year', () => {
  for (let day = 0; day < 366; day++) {
    const date = new Date(Date.UTC(2028, 0, 1 + day, 12));
    const localDate = new Date(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      12,
    );
    assert.equal(
      getLogoSeason(localDate),
      selectBuildIcon(date, 'Windows').season,
      date.toISOString(),
    );
  }
});

test('each Windows seasonal package has its artwork and complete runtime pixels', async () => {
  for (const season of [
    'winter',
    'halloween',
    'easter',
    'birthday',
    'valentine',
  ]) {
    const config = JSON.parse(
      await readFile(
        new URL(`../src-tauri/tauri.${season}.conf.json`, import.meta.url),
        'utf8',
      ),
    );
    assert.deepEqual(config.bundle.icon, [`icons/${season}.ico`]);
    const rgba = await readFile(
      new URL(`../src-tauri/icons/${season}.rgba`, import.meta.url),
    );
    const ico = await readFile(
      new URL(`../src-tauri/icons/${season}.ico`, import.meta.url),
    );
    const png = await readFile(
      new URL(`../public/seasonal/logo-${season}.png`, import.meta.url),
    );
    assert.equal(rgba.length, 128 * 128 * 4);
    assert.equal(ico.readUInt16LE(2), 1);
    assert.equal(ico.readUInt16LE(4), 5); // Favicon through high-DPI taskbar sizes.
    assert.equal(png.readUInt32BE(16), 512);
    assert.equal(png.readUInt32BE(20), 512);
  }
});
