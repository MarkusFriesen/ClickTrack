import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { TOURS } from './tour-steps';

const root = path.resolve(import.meta.dirname, '../components');
const sources = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => readFileSync(path.join(root, f), 'utf8'))
  .join('\n');

test('every tour step points at something the screens still mark', () => {
  for (const [name, { ready, steps }] of Object.entries(TOURS)) {
    const selectors = [ready, ...steps.flatMap((s) => [...(s.at ?? []), s.instead?.at ?? ''])];
    for (const [, mark] of selectors.join(' ').matchAll(/data-tour="([\w-]+)"/g))
      assert.ok(sources.includes(`data-tour="${mark}"`), `${name}: ${mark}`);
  }
});

test('a tour stays short', () => {
  for (const { steps } of Object.values(TOURS)) assert.ok(steps.length <= 8);
});
