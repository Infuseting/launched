import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectBuildIcon } from '../scripts/select-build-icon.mjs';

test('Windows packaging uses the December icon at the Paris month boundary', () => {
  const november = selectBuildIcon(new Date('2026-11-30T22:59:59Z'), 'Windows');
  const december = selectBuildIcon(new Date('2026-11-30T23:00:00Z'), 'Windows');
  const january = selectBuildIcon(new Date('2026-12-31T23:00:00Z'), 'Windows');
  assert.equal(november.args, '');
  assert.equal(december.month, 12);
  assert.equal(december.day, 1);
  assert.equal(december.season, 'winter');
  assert.equal(december.args, '--config src-tauri/tauri.winter.conf.json');
  assert.equal(january.month, 1);
  assert.equal(january.season, 'normal');
  assert.equal(january.args, '');
});

test('other platforms keep their packaging icons while sharing the exact build season', () => {
  for (const os of ['Linux', 'macOS']) {
    assert.deepEqual(selectBuildIcon(new Date('2026-12-15T12:00:00Z'), os), {
      month: 12,
      day: 15,
      season: 'winter',
      args: '',
    });
  }
});

test('month-long themes include both boundaries in Paris', () => {
  for (const [before, start, end, after, season] of [
    [
      '2026-09-30T21:59:59Z',
      '2026-09-30T22:00:00Z',
      '2026-10-31T22:59:59Z',
      '2026-10-31T23:00:00Z',
      'halloween',
    ],
    [
      '2026-03-31T21:59:59Z',
      '2026-03-31T22:00:00Z',
      '2026-04-30T21:59:59Z',
      '2026-04-30T22:00:00Z',
      'easter',
    ],
  ]) {
    assert.equal(selectBuildIcon(new Date(before), 'Windows').season, 'normal');
    for (const instant of [start, end]) {
      const selected = selectBuildIcon(new Date(instant), 'Windows');
      assert.equal(selected.season, season);
      assert.equal(
        selected.args,
        `--config src-tauri/tauri.${season}.conf.json`,
      );
    }
    assert.equal(selectBuildIcon(new Date(after), 'Windows').season, 'normal');
  }
});

test('birthday and Valentine icons apply to a single Paris day each year', () => {
  for (const year of [2026, 2027, 2028]) {
    for (const [start, end, before, after, season] of [
      [
        `${year}-06-27T22:00:00Z`,
        `${year}-06-28T21:59:59Z`,
        `${year}-06-27T21:59:59Z`,
        `${year}-06-28T22:00:00Z`,
        'birthday',
      ],
      [
        `${year}-02-13T23:00:00Z`,
        `${year}-02-14T22:59:59Z`,
        `${year}-02-13T22:59:59Z`,
        `${year}-02-14T23:00:00Z`,
        'valentine',
      ],
    ]) {
      for (const instant of [start, end]) {
        assert.equal(
          selectBuildIcon(new Date(instant), 'Windows').season,
          season,
        );
        assert.equal(
          selectBuildIcon(new Date(instant), 'Windows').args,
          `--config src-tauri/tauri.${season}.conf.json`,
        );
      }
      for (const instant of [before, after]) {
        assert.equal(
          selectBuildIcon(new Date(instant), 'Windows').season,
          'normal',
        );
        assert.equal(selectBuildIcon(new Date(instant), 'Windows').args, '');
      }
    }
  }
});
