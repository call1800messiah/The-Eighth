/**
 * Fills in what migration 034 could not read from SQL: the pixel size, type,
 * byte count and checksum of every migrated image. Pure logic; the CLI in
 * backfill-images.ts supplies the store.
 */
import { createHash } from 'node:crypto';
import { imageSize } from 'image-size';

export interface BackfillFields {
  width: number;
  height: number;
  mime: string;
  bytes: number;
  sha256: string;
}

export interface BackfillStore {
  /** Images still missing their size. */
  pending(): Promise<{ id: string; storagePath: string }[]>;
  download(path: string): Promise<Buffer>;
  update(id: string, fields: BackfillFields): Promise<void>;
}

export interface BackfillReport {
  /** Written, or on a dry run: would be written. */
  updated: number;
  failed: { id: string; reason: string }[];
}

const MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
  avif: 'image/avif',
  heif: 'image/heif',
};

/** What can be read from the file itself; throws if it is no image. */
export function readFields(file: Buffer): BackfillFields {
  const { width, height, type } = imageSize(file);
  if (!width || !height || !type) {
    throw new Error('not an image');
  }
  return {
    width,
    height,
    mime: MIME_TYPES[type] ?? `image/${type}`,
    bytes: file.length,
    sha256: createHash('sha256').update(file).digest('hex'),
  };
}

/** Reads every pending image; writes only when `apply` is set. One failure never stops the run. */
export async function backfillAll(store: BackfillStore, apply: boolean): Promise<BackfillReport> {
  const report: BackfillReport = { updated: 0, failed: [] };
  for (const { id, storagePath } of await store.pending()) {
    let fields: BackfillFields;
    try {
      fields = readFields(await store.download(storagePath));
    } catch (error) {
      report.failed.push({ id, reason: (error as Error).message });
      continue;
    }
    if (apply) {
      try {
        await store.update(id, fields);
      } catch (error) {
        report.failed.push({ id, reason: `write failed: ${(error as Error).message}` });
        continue;
      }
    }
    report.updated++;
  }
  return report;
}
