import { Injectable, inject } from '@angular/core';

import type {
  DisplayRole, ImageEntityType, ImageKind, ImageLink, ImageRecord, ImageRole,
} from '../models/image';
import { ApiService } from './api.service';
import { IMAGE_WIDTH, StorageService } from './storage.service';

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
  private storage = inject(StorageService);


  async upload(file: File, kind: ImageKind, meta?: { caption?: string }): Promise<ImageRecord> {
    if (!EXTENSIONS[file.type]) {
      throw new Error('Nur PNG, JPEG, GIF oder WebP.');
    }
    const fitted = await this.storage.fitForRendering(file);
    const extension = EXTENSIONS[fitted.type] ?? EXTENSIONS[file.type];
    const [size, sha256] = await Promise.all([ImageService.dimensions(fitted), ImageService.sha256(fitted)]);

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
   * Makes `imageId` the entity's image of that role. A GM may have set one the
   * user cannot see: it is not removed by the delete below, and the insert
   * then runs into the unique index.
   */
  async setDisplayImage(entityType: ImageEntityType, entityId: string, role: DisplayRole, imageId: string): Promise<void> {
    await this.removeRole(entityType, entityId, role);

    const { error } = await this.insertLink(imageId, entityType, entityId, role);
    if (error) {
      if (error.code === '23505') {
        throw new Error(HIDDEN_IMAGE_ERROR);
      }
      console.error('Image link error:', error);
      throw error;
    }

    const { error: copyError } = await this.api.rpc('copy_entity_access_to_image' as any, {
      p_entity_type: entityType,
      p_entity_id: entityId,
      p_image_id: imageId,
    } as any) as { error: any };
    if (copyError) {
      console.error('Image access copy error:', copyError);
      throw copyError;
    }
  }


  /** Unlinks only; the image stays. */
  async clearDisplayImage(entityType: ImageEntityType, entityId: string, role: DisplayRole): Promise<void> {
    await this.removeRole(entityType, entityId, role);
  }


  async usages(imageId: string): Promise<ImageLink[]> {
    const { data, error } = await this.api.from('image_links' as any)
      .select('*')
      .eq('image_id', imageId) as { data: any; error: any };
    if (error) {
      console.error('Image usages error:', error);
      throw error;
    }
    return (data ?? []).map((row: any) => ({
      imageId: row.image_id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      role: row.role,
    }));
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


  async updateMeta(imageId: string, meta: { caption?: string; altText?: string; credit?: string }): Promise<void> {
    const changes: Record<string, string> = {};
    if (meta.caption !== undefined) { changes['caption'] = meta.caption; }
    if (meta.altText !== undefined) { changes['alt_text'] = meta.altText; }
    if (meta.credit !== undefined) { changes['credit'] = meta.credit; }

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
