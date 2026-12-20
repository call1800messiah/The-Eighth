import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { generateTokens, THEME_MAP } from './generate-tokens.lib.ts';

const json = () => JSON.parse(fs.readFileSync('docs/design/tokens.json', 'utf8'));

test('shared: carries base colours, spacing, radius, fonts and type shorthands', () => {
  const { shared } = generateTokens(json());
  assert.match(shared, /^\/\/.*npm run tokens/);
  assert.ok(shared.includes('--ground: #020408;'));
  assert.ok(shared.includes('--space-4: 1rem;'));
  assert.ok(shared.includes('--radius-md: 8px;'));
  assert.ok(shared.includes('--base-default: 18px;'));
  assert.ok(shared.includes('--font-sans: "Inter", system-ui, sans-serif;'));
  assert.ok(shared.includes('--text-body: 400 1rem/1.5 var(--font-sans);'));
  assert.ok(shared.includes('--text-page: 600 1.728rem/1.2 var(--font-display);'));
});

test('themes: one file per tenant, scoped to its body class', () => {
  const { themes } = generateTokens(json());
  assert.deepEqual(Object.keys(themes).sort(), ['tde5', 'the-eighth']);
  assert.ok(themes['the-eighth'].includes('body.the-eighth {'));
  assert.ok(themes['the-eighth'].includes('--accent: #e3cc5a;'));
  assert.ok(themes['tde5'].includes('body.tde5 {'));
  assert.ok(themes['tde5'].includes('--accent: #72a67f;'));
  assert.ok(themes['tde5'].includes('--ornament-hair: rgba(0, 0, 0, 0);'));
});

test('themes: shared tokens never appear in a theme file', () => {
  const { themes } = generateTokens(json());
  assert.ok(!themes['tde5'].includes('--ink:'));
  assert.ok(!themes['tde5'].includes('--space-4:'));
});

test('a non-theme token that differs between themes is refused', () => {
  const data = json();
  const ink = data.color.tokens.find((t: any) => t.name === 'ink');
  ink.value = { 'das-achte': '#e9e4d4', tde5: '#ffffff' };
  assert.throws(() => generateTokens(data), /ink/);
});

test('a theme without a tenant mapping is refused', () => {
  const data = json();
  data.color.themes.push({ id: 'pergament', name: 'Pergament' });
  assert.throws(() => generateTokens(data), /pergament/);
});

test('THEME_MAP maps the design theme das-achte to the tenant the-eighth', () => {
  assert.equal(THEME_MAP['das-achte'], 'the-eighth');
  assert.equal(THEME_MAP['tde5'], 'tde5');
});

test('a {token} reference becomes a var() of that token', () => {
  const { shared } = generateTokens(json());
  assert.ok(shared.includes('--type-person: var(--teal);'));
  assert.ok(!shared.includes('{'.repeat(1) + 'teal}'));
});

test('a reference to an unknown token is refused', () => {
  const data = json();
  data.color.tokens.find((t: any) => t.name === 'type-note').value = '{nope}';
  assert.throws(() => generateTokens(data), /nope/);
});

test('a shared token that refers to a theme token is refused', () => {
  // :root resolves var(--accent) once, to the base theme's value; body.<tenant>
  // overrides would never reach it.
  const data = json();
  data.color.tokens.find((t: any) => t.name === 'type-note').value = '{accent}';
  assert.throws(() => generateTokens(data), /type-note.*accent/);
});
