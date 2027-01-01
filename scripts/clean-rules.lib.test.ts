import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MERGES, cleanAll, cleanRule } from './clean-rules.lib.ts';
import type { RuleRow, RuleStore } from './clean-rules.lib.ts';

const merges = MERGES['the-eighth'];

function fakeStore(rows: RuleRow[], live: Record<string, Record<string, unknown> | null> = {}) {
  const writes: Record<string, unknown> = {};
  const store: RuleStore = {
    all: async () => rows,
    read: async id => id in live ? live[id] : rows.find(row => row.id === id)!.metadata,
    write: async (id, metadata) => {
      if (id === 'broken') throw new Error('no connection');
      writes[id] = metadata;
    },
  };
  return { store, writes };
}

test('attributes become capitals; empty and missing ones stay as they are', () => {
  assert.deepEqual(cleanRule('skill', { attributeOne: 'kl', attributeTwo: 'IN', attributeThree: '' }, merges),
    [{ field: 'attributeOne', from: 'kl', to: 'KL' }]);
  assert.deepEqual(cleanRule('feat', null, merges), []);
});

test('categories are merged per rule type', () => {
  assert.equal(cleanRule('skill', { category: 'Kampf' }, merges)[0].to, 'Kampftechniken');
  assert.equal(cleanRule('feat', { category: 'Kampf' }, merges)[0].to, 'Kampfsonderfertigkeit');
  assert.equal(cleanRule('feat', { category: 'Magische Sonderfertigkeiten' }, merges)[0].to, 'Magische Sonderfertigkeit');
  assert.deepEqual(cleanRule('liturgy', { category: 'Allgemein, nur für Hochgeweihte' }, merges), []);
});

test('Merkmale are merged one by one, without doubles', () => {
  assert.equal(cleanRule('spell', { category: 'Beschwörung Dämonisch, Dämonisch, Eigenschaften' }, merges)[0].to,
    'Beschwörung, Dämonisch, Eigenschaft');
  assert.deepEqual(cleanRule('spell', { category: 'Form, Elementar (Erz)' }, merges), []);
});

test('every merge ends in a value that is itself clean', () => {
  for (const [type, values] of Object.entries(merges)) {
    for (const target of Object.values(values)) assert.deepEqual(cleanRule(type, { category: target }, merges), []);
  }
});

test('a dry run lists every change and writes nothing', async () => {
  const { store, writes } = fakeStore([
    { id: 'a', name: 'Mechanik', category: 'skill', metadata: { attributeOne: 'kl', category: 'Handwerkstalent' } },
    { id: 'b', name: 'Clean', category: 'skill', metadata: { attributeOne: 'KL', category: 'Handwerkliche Talente' } },
  ]);
  const report = await cleanAll(store, merges, false);
  assert.deepEqual(report.changed.map(({ rule, changes }) => [rule.id, changes.length]), [['a', 2]]);
  assert.deepEqual(report.categories, ['skill: Handwerkliche Talente (2)']);
  assert.deepEqual(writes, {});
});

test('applying keeps what was edited meanwhile, and goes on after a failure', async () => {
  const { store, writes } = fakeStore([
    { id: 'broken', name: 'X', category: 'skill', metadata: { attributeOne: 'kl' } },
    { id: 'gone', name: 'Y', category: 'skill', metadata: { attributeOne: 'kl' } },
    { id: 'a', name: 'Z', category: 'skill', metadata: { attributeOne: 'kl', cost: 'old' } },
  ], { gone: null, a: { attributeOne: 'kl', cost: 'new' } });
  const report = await cleanAll(store, merges, true);
  assert.deepEqual(writes, { a: { attributeOne: 'KL', cost: 'new' } });
  assert.deepEqual(report.failed.map(({ rule }) => rule.id), ['broken', 'gone']);
});
