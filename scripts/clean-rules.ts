/**
 * One-off cleanup of the rule data (#121): check attributes in capitals,
 * near-duplicate categories and Merkmale merged (MERGES in clean-rules.lib.ts).
 *
 * Usage:
 *   npm run rules:clean             # dry run, lists every change, writes nothing
 *   npm run rules:clean -- --apply  # write them
 *
 * On the server: bash scripts/run-migrations.sh --rules [--apply]. Back up the
 * database before --apply: merged categories cannot be told apart afterwards.
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';
import * as fs from 'fs';
import { MERGES, cleanAll } from './clean-rules.lib.ts';
import type { RuleStore } from './clean-rules.lib.ts';
import { fetchAll } from './convert-dates.lib.ts';

const apply = process.argv.includes('--apply');

/** Which merges apply. */
function readTenant(): string {
  if (process.env.NG_APP_TENANT) return process.env.NG_APP_TENANT.trim();
  try {
    const m = fs.readFileSync('.env', 'utf8').match(/NG_APP_TENANT\s*=\s*(\S+)/);
    return m?.[1]?.trim() || 'the-eighth';
  } catch {
    return 'the-eighth';
  }
}

function getSupabaseCredentials(): { url: string; serviceRoleKey: string } {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { url: process.env.SUPABASE_URL, serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY };
  }
  try {
    const output = execSync('npx supabase status --output env', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const vars: Record<string, string> = {};
    for (const line of output.split(/\r?\n/)) {
      const match = line.match(/^(\w+)="?([^"]*)"?$/);
      if (match) vars[match[1]] = match[2].trim();
    }
    if (vars.API_URL && vars.SERVICE_ROLE_KEY) {
      return { url: vars.API_URL, serviceRoleKey: vars.SERVICE_ROLE_KEY };
    }
  } catch {
    // fall through
  }
  throw new Error(
    'Cannot determine Supabase credentials. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or start local Supabase.',
  );
}

const tenant = readTenant();
const { url, serviceRoleKey } = getSupabaseCredentials();
const db: SupabaseClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } });

const store: RuleStore = {
  all: () => fetchAll((from, to) =>
    db.from('rules').select('id, name, category, metadata').order('category').order('name').order('id').range(from, to)),
  read: async (id) => {
    const { data, error } = await db.from('rules').select('metadata').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data?.metadata ?? null;
  },
  write: async (id, metadata) => {
    const { error } = await db.from('rules').update({ metadata }).eq('id', id);
    if (error) throw new Error(error.message);
  },
};

async function main(): Promise<void> {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} (${tenant})`);
  const { changed, failed, categories } = await cleanAll(store, MERGES[tenant] ?? {}, apply);
  for (const { rule, changes } of changed) {
    console.log(`  ${rule.category} ${rule.name}: ${changes.map(({ field, from, to }) => `${field} "${from}" -> "${to}"`).join(', ')}`);
  }
  console.log(`${changed.length} rule(s) ${apply ? 'changed' : 'would be changed'}.`);
  console.log(`Categories and Merkmale in use afterwards:\n  ${categories.join('\n  ')}`);
  if (failed.length) {
    console.error(`${failed.length} could not be written:`);
    failed.forEach(({ rule, reason }) => console.error(`  ${rule.id} ${rule.name}: ${reason}`));
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
