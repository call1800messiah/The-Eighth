import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { backfillAll } from './backfill-images.lib.ts';
import type { BackfillStore } from './backfill-images.lib.ts';

/** The smallest valid PNG header for a 2×3 image: signature plus an IHDR chunk. */
function png(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write('IHDR', 4, 'ascii');
  ihdr.writeUInt32BE(width, 8);
  ihdr.writeUInt32BE(height, 12);
  ihdr.writeUInt8(8, 16);
  ihdr.writeUInt8(6, 17);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr]);
}

function fakeStore(files: Record<string, Buffer | Error>) {
  const writes: { id: string; fields: unknown }[] = [];
  const store: BackfillStore = {
    pending: async () => Object.keys(files).map((id) => ({ id, storagePath: `images/${id}/x` })),
    download: async (path) => {
      const file = files[path.split('/')[1]];
      if (file instanceof Error) throw file;
      return file;
    },
    update: async (id, fields) => {
      writes.push({ id, fields });
    },
  };
  return { store, writes };
}

test('dry run reads every image and writes nothing', async () => {
  const { store, writes } = fakeStore({ good: png(2, 3), broken: Buffer.from('not an image') });

  const report = await backfillAll(store, false);

  assert.equal(report.updated, 1);
  assert.deepEqual(report.failed.map((f) => f.id), ['broken']);
  assert.deepEqual(writes, []);
});

test('apply writes size, type, bytes and checksum', async () => {
  const file = png(2, 3);
  const { store, writes } = fakeStore({ good: file });

  const report = await backfillAll(store, true);

  assert.equal(report.updated, 1);
  assert.deepEqual(writes, [{
    id: 'good',
    fields: {
      width: 2,
      height: 3,
      mime: 'image/png',
      bytes: file.length,
      sha256: createHash('sha256').update(file).digest('hex'),
    },
  }]);
});

test('a file that cannot be downloaded is reported, the rest still runs', async () => {
  const { store, writes } = fakeStore({ gone: new Error('Object not found'), good: png(4, 4) });

  const report = await backfillAll(store, true);

  assert.deepEqual(report.failed, [{ id: 'gone', reason: 'Object not found' }]);
  assert.deepEqual(writes.map((w) => w.id), ['good']);
});

test('a failed write is reported and does not stop the run', async () => {
  const { store } = fakeStore({ a: png(1, 1), b: png(1, 1) });
  store.update = async (id) => {
    if (id === 'a') throw new Error('denied');
  };

  const report = await backfillAll(store, true);

  assert.equal(report.updated, 1);
  assert.deepEqual(report.failed, [{ id: 'a', reason: 'write failed: denied' }]);
});
