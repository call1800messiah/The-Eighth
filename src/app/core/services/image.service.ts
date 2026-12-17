import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type {
  DisplayRole, ImageEntityType, ImageKind, ImageRecord, ImageRole, ImageUsage, TaggedImage,
} from '../models/image';
import type { InGameDate } from '@the-eighth/fantasy-calendar';

import { ApiService } from './api.service';
import { IMAGE_WIDTH, StorageService } from './storage.service';
import { RealtimeService } from './supabase-realtime.service';

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

const HIDDEN_IMAGE_ERROR = 'Ein verborgenes Bild ist hier bereits gesetzt. Bitte die Spielleitung, es zu entfernen.';

/**
 * Images as records of their own (`images`), shown on entities through links
 * (`image_links`). The row is written before the file: the storage policies
 * look the owner up in it.
 */
@Injectable({
  providedIn: 'root'
})
export class ImageService {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private storage = inject(StorageService);


  /**
   * Stores the file as a new image. It is scaled down to what the image
   * renderer takes unless `keepSize` is set: a combat map keeps its full
   * resolution and is served as stored when it is too large to render.
   */
  async upload(file: File, kind: ImageKind, meta?: { caption?: string; keepSize?: boolean }): Promise<ImageRecord> {
    if (!EXTENSIONS[file.type]) {
      throw new Error('Nur PNG, JPEG, GIF oder WebP.');
    }
    const fitted = meta?.keepSize ? file : await this.storage.fitForRendering(file);
    const extension = EXTENSIONS[fitted.type] ?? EXTENSIONS[file.type];
    // The hash identifies what the user picked, so findDuplicate matches a
    // re-upload even when fitting changed the stored bytes
    const [size, sha256] = await Promise.all([ImageService.dimensions(fitted), ImageService.sha256(file)]);

    // Never the user's file name: it can hold anything, and storage keys are picky
    const id = crypto.randomUUID();
    const storagePath = `images/${id}/${StorageService.uniqueName(`${kind}.${extension}`)}`;

    const { data, error } = await this.api.from('images' as any)
      .insert({
        id,
        storage_path: storagePath,
        width: size?.width ?? null,
        height: size?.height ?? null,
        mime: fitted.type || file.type,
        bytes: fitted.size,
        sha256,
        kind,
        caption: meta?.caption ?? '',
      })
      .select()
      .single() as { data: any; error: any };
    if (error) {
      console.error('Image insert error:', error);
      throw error;
    }

    try {
      await this.storage.uploadTo(storagePath, fitted);
    } catch (uploadError) {
      const { error: rollbackError } = await this.api.from('images' as any).delete().eq('id', id) as { error: any };
      if (rollbackError) {
        console.error('Image rollback error:', rollbackError);
      }
      throw uploadError;
    }

    return this.transform(data);
  }


  /**
   * Images tagged with the entity, limited by RLS to those the viewer may see,
   * each with every person tagged in it. The `match` alias is inner-joined to
   * filter by entity; the plain `image_links` embed still returns every tag
   * (RLS hides tags to entities the viewer cannot see).
   */
  watchTagged(entityType: ImageEntityType, entityId: string, kind?: ImageKind): Observable<TaggedImage[]> {
    return this.realtime.watch<any>(
      'images',
      (query: any) => {
        let filtered = query
          .select('*, match:image_links!inner(entity_type, entity_id), image_links(entity_type, entity_id, role)')
          .eq('match.entity_type', entityType)
          .eq('match.entity_id', entityId);
        if (kind) {
          filtered = filtered.eq('kind', kind);
        }
        return filtered.order('created_at');
      },
      `tagged-${entityType}-${entityId}-${kind ?? 'all'}`,
      ['image_links'],
    ).pipe(
      map(rows => rows.map(row => ({
        ...this.transform(row),
        people: (row.image_links ?? [])
          .filter((link: any) => link.entity_type === 'person' && link.role === 'depicts')
          .map((link: any) => link.entity_id),
      }))),
    );
  }


  async findDuplicate(file: File): Promise<ImageRecord | null> {
    const sha256 = await ImageService.sha256(file);
    const { data, error } = await this.api.from('images' as any)
      .select('*')
      .eq('sha256', sha256)
      .limit(1) as { data: any; error: any };
    if (error) {
      console.error('Image duplicate lookup error:', error);
      throw error;
    }
    return data?.length ? this.transform(data[0]) : null;
  }


  async link(imageId: string, entityType: ImageEntityType, entityId: string, role: ImageRole = 'depicts'): Promise<void> {
    const { error } = await this.insertLink(imageId, entityType, entityId, role);
    if (error) {
      console.error('Image link error:', error);
      throw error;
    }
  }


  /** Tags several entities of one type in one insert: all or none. */
  async linkMany(imageId: string, entityType: ImageEntityType, entityIds: string[], role: ImageRole = 'depicts'): Promise<void> {
    if (!entityIds.length) {
      return;
    }
    const { error } = await this.api.from('image_links' as any).insert(entityIds.map(entityId => ({
      image_id: imageId,
      entity_type: entityType,
      entity_id: entityId,
      role,
    }))) as { error: any };
    if (error) {
      console.error('Image link error:', error);
      throw error;
    }
  }


  /** Removes the tags of several entities of one type in one delete. */
  async unlinkMany(imageId: string, entityType: ImageEntityType, entityIds: string[], role: ImageRole): Promise<void> {
    if (!entityIds.length) {
      return;
    }
    const { error } = await this.api.from('image_links' as any)
      .delete()
      .eq('image_id', imageId)
      .eq('entity_type', entityType)
      .in('entity_id', entityIds)
      .eq('role', role) as { error: any };
    if (error) {
      console.error('Image unlink error:', error);
      throw error;
    }
  }


  /**
   * Tags every image with every entity (`depicts`) in one request; a tag an
   * image already has is skipped. Tagging belongs to the image's owner or a
   * GM, so the whole request fails if any image is someone else's.
   */
  async tagImages(imageIds: string[], tags: { entityType: ImageEntityType; entityId: string }[]): Promise<void> {
    const rows = imageIds.flatMap(imageId => tags.map(tag => ({
      image_id: imageId,
      entity_type: tag.entityType,
      entity_id: tag.entityId,
      role: 'depicts',
    })));
    if (!rows.length) {
      return;
    }
    const { error } = await this.api.from('image_links' as any)
      .upsert(rows, { onConflict: 'image_id,entity_type,entity_id,role', ignoreDuplicates: true }) as { error: any };
    if (error) {
      console.error('Image tag error:', error);
      throw error;
    }
  }


  /** Removes one entity's tag (`depicts`) from every image in one request. */
  async untagImages(imageIds: string[], entityType: ImageEntityType, entityId: string): Promise<void> {
    if (!imageIds.length) {
      return;
    }
    const { error } = await this.api.from('image_links' as any)
      .delete()
      .in('image_id', imageIds)
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('role', 'depicts') as { error: any };
    if (error) {
      console.error('Image untag error:', error);
      throw error;
    }
  }


  async unlink(imageId: string, entityType: ImageEntityType, entityId: string, role: ImageRole): Promise<void> {
    const { error } = await this.api.from('image_links' as any)
      .delete()
      .eq('image_id', imageId)
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('role', role) as { error: any };
    if (error) {
      console.error('Image unlink error:', error);
      throw error;
    }
  }


  /**
   * Makes `imageId` the entity's image of that role, in one database call so
   * a failure keeps the old one. A GM may have set one the user cannot see:
   * it is not replaced, and the insert runs into the unique index (23505).
   */
  async setDisplayImage(entityType: ImageEntityType, entityId: string, role: DisplayRole, imageId: string): Promise<void> {
    const { error } = await this.api.rpc('set_display_image' as any, {
      p_entity_type: entityType,
      p_entity_id: entityId,
      p_role: role,
      p_image_id: imageId,
    } as any) as { error: any };
    if (error) {
      if (error.code === '23505') {
        throw new Error(HIDDEN_IMAGE_ERROR);
      }
      console.error('Set display image error:', error);
      throw error;
    }
  }


  /** Unlinks only; the image stays. */
  async clearDisplayImage(entityType: ImageEntityType, entityId: string, role: DisplayRole): Promise<void> {
    await this.removeRole(entityType, entityId, role);
  }


  /**
   * Every use of the image, also those on entities the viewer cannot see and
   * as a fight's map, so a delete warns about all of them. Empty unless the
   * viewer may delete the image (GM or owner).
   */
  async usages(imageId: string): Promise<ImageUsage[]> {
    const { data, error } = await this.api.rpc('image_usages' as any, { p_image_id: imageId } as any) as { data: any; error: any };
    if (error) {
      console.error('Image usages error:', error);
      throw error;
    }
    return (data ?? []).map((row: any) => ({
      entityType: row.entity_type,
      entityId: row.entity_id,
      role: row.role,
    }));
  }


  /** Owner of the image, or null if the viewer cannot read it. */
  async ownerOf(imageId: string): Promise<string | null> {
    const { data, error } = await this.api.from('images' as any)
      .select('owner_id')
      .eq('id', imageId)
      .maybeSingle() as { data: any; error: any };
    if (error) {
      console.error('Image owner error:', error);
      throw error;
    }
    return data?.owner_id ?? null;
  }


  /** The file first, so a failure never leaves a row pointing at nothing visible. Links cascade. */
  async delete(imageId: string): Promise<void> {
    const { data, error } = await this.api.from('images' as any)
      .select('storage_path')
      .eq('id', imageId)
      .single() as { data: any; error: any };
    if (error) {
      console.error('Image lookup error:', error);
      throw error;
    }
    if (data?.storage_path) {
      await this.storage.removePath(data.storage_path);
    }

    const { error: deleteError } = await this.api.from('images' as any)
      .delete()
      .eq('id', imageId) as { error: any };
    if (deleteError) {
      console.error('Image delete error:', deleteError);
      throw deleteError;
    }
  }


  async updateMeta(
    imageId: string,
    meta: { caption?: string; altText?: string; credit?: string; date?: InGameDate | null },
  ): Promise<void> {
    const changes: Record<string, string | number | null> = {};
    if (meta.caption !== undefined) { changes['caption'] = meta.caption; }
    if (meta.altText !== undefined) { changes['alt_text'] = meta.altText; }
    if (meta.credit !== undefined) { changes['credit'] = meta.credit; }
    if (meta.date !== undefined) {
      changes['in_game_day'] = meta.date ? meta.date.day : null;
      changes['in_game_precision'] = meta.date ? meta.date.precision : null;
    }

    const { error } = await this.api.from('images' as any)
      .update(changes)
      .eq('id', imageId) as { error: any };
    if (error) {
      console.error('Image update error:', error);
      throw error;
    }
  }


  private async removeRole(entityType: ImageEntityType, entityId: string, role: DisplayRole): Promise<void> {
    const { error } = await this.api.from('image_links' as any)
      .delete()
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('role', role) as { error: any };
    if (error) {
      console.error('Image unlink error:', error);
      throw error;
    }
  }


  private async insertLink(imageId: string, entityType: ImageEntityType, entityId: string, role: ImageRole): Promise<{ error: any }> {
    return await this.api.from('image_links' as any).insert({
      image_id: imageId,
      entity_type: entityType,
      entity_id: entityId,
      role,
    }) as { error: any };
  }


  private transform(row: any): ImageRecord {
    return {
      id: row.id,
      storagePath: row.storage_path,
      width: row.width ?? null,
      height: row.height ?? null,
      kind: row.kind,
      caption: row.caption ?? '',
      owner: row.owner_id,
      url: this.storage.getPublicURL(row.storage_path),
      thumbUrl: this.storage.getImageURL(row.storage_path, IMAGE_WIDTH.thumb),
    };
  }


  /** Pixel size, or null for anything the browser cannot decode. */
  private static async dimensions(file: File): Promise<{ width: number; height: number } | null> {
    try {
      const bitmap = await createImageBitmap(file);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return size;
    } catch {
      return null;
    }
  }


  private static async sha256(file: File): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
}
