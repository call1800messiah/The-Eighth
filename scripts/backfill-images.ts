/**
 * One-off backfill after migration 034: pixel size, type, byte count and
 * checksum of every image that has no size yet (the migrated ones).
 *
 * Usage:
 *   npm run images:backfill             # dry run, writes nothing
 *   npm run images:backfill -- --apply  # update rows
 *
 * On the server: bash scripts/run-migrations.sh --images [--apply], which
 * passes SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (and NG_APP_TENANT, the
 * storage bucket, if set).
 *
 * Images that cannot be read are listed and left as they are; the app shows
 * them without a known size. Exit code 1 only if a write failed.
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';
import * as fs from 'fs';
import { backfillAll } from './backfill-images.lib.ts';
import type { BackfillStore } from './backfill-images.lib.ts';
import { fetchAll } from './convert-dates.lib.ts';

const apply = process.argv.includes('--apply');

/** The storage bucket is named after the tenant (migration 026). */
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

const bucket = readTenant();
const { url, serviceRoleKey } = getSupabaseCredentials();
const db: SupabaseClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } });

const store: BackfillStore = {
  pending: async () =>
    (await fetchAll((from, to) =>
      // Migrated combat maps already have their size, but no checksum
      db.from('images').select('id, storage_path').or('width.is.null,sha256.is.null').order('id').range(from, to),
    )).map((row) => ({ id: row.id, storagePath: row.storage_path })),
  download: async (path) => {
    const { data, error } = await db.storage.from(bucket).download(path);
    if (error || !data) throw new Error(error?.message || 'no data');
    return Buffer.from(await data.arrayBuffer());
  },
  update: async (id, fields) => {
    const { error } = await db.from('images').update(fields).eq('id', id);
    if (error) throw new Error(error.message);
  },
};

async function main(): Promise<void> {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} (bucket ${bucket})`);
  const { updated, failed } = await backfillAll(store, apply);
  console.log(`${updated} image(s) ${apply ? 'updated' : 'would be updated'}.`);
  const unreadable = failed.filter((f) => !f.reason.startsWith('write failed'));
  const writeErrors = failed.filter((f) => f.reason.startsWith('write failed'));
  if (unreadable.length) {
    console.log(`${unreadable.length} could not be read and were left untouched:`);
    unreadable.forEach((f) => console.log(`  ${f.id}: ${f.reason}`));
  }
  if (writeErrors.length) {
    console.error(`${writeErrors.length} could not be written:`);
    writeErrors.forEach((f) => console.error(`  ${f.id}: ${f.reason}`));
    // A missing or broken file is expected now and then; a failed write is not.
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
