import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const virtual = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;

const source = await readFile(
  new URL('../src/utils/skinStudio.ts', import.meta.url),
  'utf8',
);
const code = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;

const {
  validateSkinDimensions,
  detectSkinVariantFromPixels,
  computeRgbaSignature,
  findActiveLibrarySkinId,
  filterSkinLibrary,
  resolveStageSkin,
} = await import(virtual(code));

function createRgbaBuffer(width, height, fill = [120, 80, 40, 255]) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = fill[0];
    buf[i + 1] = fill[1];
    buf[i + 2] = fill[2];
    buf[i + 3] = fill[3];
  }
  return buf;
}

function clearRegion(buf, width, rx, ry, rw, rh, scale = 1) {
  for (let y = ry * scale; y < (ry + rh) * scale; y++) {
    for (let x = rx * scale; x < (rx + rw) * scale; x++) {
      const idx = (y * width + x) * 4;
      buf[idx] = 0;
      buf[idx + 1] = 0;
      buf[idx + 2] = 0;
      buf[idx + 3] = 0;
    }
  }
}

test('validateSkinDimensions accepts 64x64 and 128x128 and rejects others', () => {
  assert.equal(validateSkinDimensions(64, 64).valid, true);
  assert.equal(validateSkinDimensions(128, 128).valid, true);
  assert.equal(validateSkinDimensions(64, 32).valid, false);
  assert.equal(validateSkinDimensions(256, 256).valid, false);
});

test('detectSkinVariantFromPixels identifies classic vs slim for 64x64 and 128x128 skins', () => {
  const classic = createRgbaBuffer(64, 64);
  assert.equal(detectSkinVariantFromPixels(classic, 64, 64), 'classic');

  const slim = createRgbaBuffer(64, 64);
  clearRegion(slim, 64, 50, 16, 2, 4);
  clearRegion(slim, 64, 54, 20, 2, 12);
  clearRegion(slim, 64, 42, 48, 2, 4);
  clearRegion(slim, 64, 46, 52, 2, 12);
  assert.equal(detectSkinVariantFromPixels(slim, 64, 64), 'slim');

  const hdSlim = createRgbaBuffer(128, 128);
  clearRegion(hdSlim, 128, 50, 16, 2, 4, 2);
  clearRegion(hdSlim, 128, 54, 20, 2, 12, 2);
  clearRegion(hdSlim, 128, 42, 48, 2, 4, 2);
  clearRegion(hdSlim, 128, 46, 52, 2, 12, 2);
  assert.equal(detectSkinVariantFromPixels(hdSlim, 128, 128), 'slim');
});

test('computeRgbaSignature produces deterministic hashes that change on pixel edits', () => {
  const a = createRgbaBuffer(64, 64, [10, 20, 30, 255]);
  const b = createRgbaBuffer(64, 64, [10, 20, 30, 255]);
  assert.equal(computeRgbaSignature(a), computeRgbaSignature(b));
  b[0] = 11;
  assert.notEqual(computeRgbaSignature(a), computeRgbaSignature(b));
});

test('findActiveLibrarySkinId matches both pixel signature and arm variant', () => {
  const library = [
    { id: '1', name: 'A', textureB64: 'x', variant: 'classic', addedAt: '' },
    { id: '2', name: 'B', textureB64: 'y', variant: 'slim', addedAt: '' },
  ];
  const hashes = { 1: 'deadbeef00000001', 2: 'deadbeef00000001' };

  assert.equal(
    findActiveLibrarySkinId(library, hashes, 'deadbeef00000001', 'slim'),
    '2',
  );
  assert.equal(
    findActiveLibrarySkinId(library, hashes, '0000000000000000', 'classic'),
    null,
  );
});

test('filterSkinLibrary filters by name query and variant', () => {
  const library = [
    {
      id: '1',
      name: 'Chevalier',
      textureB64: '',
      variant: 'classic',
      addedAt: '',
    },
    {
      id: '2',
      name: 'Mage Sylvestre',
      textureB64: '',
      variant: 'slim',
      addedAt: '',
    },
    {
      id: '3',
      name: 'Chevalier Noir',
      textureB64: '',
      variant: 'slim',
      addedAt: '',
    },
  ];

  assert.deepEqual(
    filterSkinLibrary(library, 'chevalier', 'all').map((s) => s.id),
    ['1', '3'],
  );
  assert.deepEqual(
    filterSkinLibrary(library, 'chevalier', 'slim').map((s) => s.id),
    ['3'],
  );
});

test('resolveStageSkin prioritizes hovered, keeps inspected when hovering the inspected card, then falls back', () => {
  const hovered = {
    id: 'h',
    name: 'Hover',
    textureB64: 'hb64',
    variant: 'slim',
    addedAt: '',
  };
  const inspected = {
    id: 'i',
    name: 'Inspect',
    textureB64: 'ib64',
    variant: 'classic',
    addedAt: '',
  };

  assert.equal(
    resolveStageSkin({
      hovered,
      inspected,
      currentSkinB64: 'ab64',
      currentVariant: 'classic',
    }).source,
    'hover',
  );
  assert.equal(
    resolveStageSkin({
      hovered: inspected,
      inspected,
      currentSkinB64: 'ab64',
      currentVariant: 'classic',
    }).source,
    'inspected',
  );
  assert.equal(
    resolveStageSkin({
      hovered: null,
      inspected,
      currentSkinB64: 'ab64',
      currentVariant: 'classic',
    }).source,
    'inspected',
  );
  assert.equal(
    resolveStageSkin({
      hovered: null,
      inspected: null,
      currentSkinB64: 'ab64',
      currentVariant: 'slim',
    }).textureB64,
    'ab64',
  );
});
