import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';

import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { StorageService } from '../../core/services/storage.service';
import { ImageService } from '../../core/services/image.service';
import { CombatService } from './combat.service';
import type { Database } from '../../../types/supabase';
import { BLANK_MAP, DEFAULT_GRID, GRID_SIZE_LIMITS, type Grid, type Point, type Size } from '../map/geometry';

/**
 * The battle map of the running combat session (migration 014). Its image is
 * an `images` row of kind combat_map (migration 034), and the grid belongs to
 * that image (`image_map_settings`), so it comes along wherever the map is
 * used. A map without an image keeps its grid on the `combat_maps` row.
 */
export interface CombatMap {
  id: string;
  /** The map image, if one is set. */
  imageId: string | null;
  /** Public URL of the map image, if one was uploaded. */
  imageUrl: string | null;
  imagePath: string | null;
  /** Map size in map pixels: the image's, or the blank area's. */
  size: Size;
  grid: Grid;
}

/** Raster formats only: an SVG could carry scripts (same rule as scene images). */
export const MAP_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/** `untagged`: the map is set, but could not be tagged with the place. */
export type UploadResult = 'ok' | 'untagged' | 'failed';

/**
 * Map, grid and token positions for the combat view. Everyone reads them
 * live; only GMs write (RLS). Positions are in map pixels.
 */
@Injectable({
  providedIn: 'root'
})
export class CombatMapService {
  private api = inject(ApiService);
  private combat = inject(CombatService);
  private images = inject(ImageService);
  private realtime = inject(RealtimeService);
  private storage = inject(StorageService);

  private map$: Observable<CombatMap | null>;
  private tokens$: Observable<Map<string, Point>>;


  /** null while no map was set up for the running session. */
  getMap(): Observable<CombatMap | null> {
    if (!this.map$) {
      this.map$ = this.realtime.watch<any>(
        'combat_maps',
        query => query
          .select('*, combat_sessions!inner(is_active), map_image:images(id, storage_path, width, height, image_map_settings(*))')
          .eq('combat_sessions.is_active', true),
        'combat-map',
        // The image's path and size are fixed at upload; changing the map changes the row
        ['combat_sessions', 'image_map_settings'],
      ).pipe(
        catchError(() => of([])),
        map(rows => rows[0] ? this.transform(rows[0]) : null),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    }
    return this.map$;
  }


  /** Placed tokens of the running session by combatant id. Combatants without one stand in the staging row. */
  getTokenPositions(): Observable<Map<string, Point>> {
    if (!this.tokens$) {
      this.tokens$ = this.realtime.watch<{ combatant_id: string; x: number; y: number }>(
        'combat_tokens',
        query => query
          .select('combatant_id, x, y, combatants!inner(combat_sessions!inner(is_active))')
          .eq('combatants.combat_sessions.is_active', true),
        'combat-tokens',
        ['combat_sessions'],
      ).pipe(
        catchError(() => of([])),
        map(rows => new Map<string, Point>(rows.map(row => [row.combatant_id, { x: row.x, y: row.y }] as [string, Point]))),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    }
    return this.tokens$;
  }


  async moveToken(combatantId: string, position: Point): Promise<boolean> {
    const { error } = await this.api.from('combat_tokens').upsert({
      combatant_id: combatantId,
      x: Math.round(position.x * 10) / 10,
      y: Math.round(position.y * 10) / 10,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'combatant_id' });
    return this.ok(error);
  }


  /** Writes the grid to the map image's settings, or to the map row while it has no image. */
  async updateGrid(changes: Partial<Grid>): Promise<boolean> {
    const mapId = await this.ensureMap();
    if (!mapId) {
      return false;
    }
    const update: Database['public']['Tables']['image_map_settings']['Update'] = {};
    if (changes.enabled !== undefined) update.grid_enabled = changes.enabled;
    if (changes.size !== undefined) {
      update.grid_size = Math.min(Math.max(changes.size, GRID_SIZE_LIMITS.min), GRID_SIZE_LIMITS.max);
    }
    if (changes.offsetX !== undefined) update.grid_offset_x = changes.offsetX;
    if (changes.offsetY !== undefined) update.grid_offset_y = changes.offsetY;

    const imageId = await this.currentImageId(mapId);
    const { error } = imageId
      ? await this.api.from('image_map_settings').update(update).eq('image_id', imageId)
      : await this.api.from('combat_maps').update({ ...update, updated_at: new Date().toISOString() }).eq('id', mapId);
    return this.ok(error);
  }


  /**
   * Sets the file as the running fight's map. A file already stored as a
   * combat map is that map again (stored once, grid included); otherwise it
   * becomes a new combat-map image with the default grid. With a place, the
   * map is tagged as a map of that place. The previous image stays in the
   * gallery. The image's pixel size becomes the map's coordinate space.
   */
  async uploadImage(file: File, placeId?: string | null): Promise<UploadResult> {
    if (!MAP_IMAGE_TYPES.includes(file.type)) {
      return 'failed';
    }
    const stored = await this.images.findDuplicate(file).catch(() => null);
    let imageId: string;
    if (stored?.kind === 'combat_map') {
      if (!await this.useImage(stored.id)) {
        return 'failed';
      }
      imageId = stored.id;
    } else {
      const uploaded = await this.uploadNew(file);
      if (!uploaded) {
        return 'failed';
      }
      imageId = uploaded;
    }
    return placeId && !await this.tagWithPlace(imageId, placeId) ? 'untagged' : 'ok';
  }


  /** Points the running fight's map at a stored image, giving it the default grid if it has none. */
  async useImage(imageId: string): Promise<boolean> {
    const mapId = await this.ensureMap();
    if (!mapId) {
      return false;
    }
    const { error: settingsError } = await this.api.from('image_map_settings')
      .upsert({ image_id: imageId }, { onConflict: 'image_id', ignoreDuplicates: true });
    if (!this.ok(settingsError)) {
      return false;
    }
    const { error } = await this.api.from('combat_maps')
      .update({ image_id: imageId, updated_at: new Date().toISOString() })
      .eq('id', mapId);
    return this.ok(error);
  }


  /** The running fight's place, if it has one. */
  async getPlaceId(): Promise<string | null> {
    const sessionId = await this.combat.ensureActiveSession();
    if (!sessionId) {
      return null;
    }
    const { data, error } = await this.api.from('combat_sessions')
      .select('place_id').eq('id', sessionId).single() as { data: any; error: any };
    return this.ok(error) ? data?.place_id ?? null : null;
  }


  async setPlace(placeId: string | null): Promise<boolean> {
    const sessionId = await this.combat.ensureActiveSession();
    if (!sessionId) {
      return false;
    }
    const { error } = await this.api.from('combat_sessions').update({ place_id: placeId }).eq('id', sessionId);
    return this.ok(error);
  }


  /** Sends every combatant of the running fight back to the staging row. */
  async resetTokens(): Promise<boolean> {
    const sessionId = await this.combat.ensureActiveSession();
    if (!sessionId) {
      return true;
    }
    const { data, error } = await this.api.from('combatants')
      .select('id').eq('combat_session_id', sessionId) as { data: any; error: any };
    if (!this.ok(error)) {
      return false;
    }
    const ids = (data ?? []).map((row: { id: string }) => row.id);
    if (!ids.length) {
      return true;
    }
    const { error: deleteError } = await this.api.from('combat_tokens').delete().in('combatant_id', ids);
    return this.ok(deleteError);
  }


  /** A new combat-map image with the default grid as the running fight's map; its id, or null. */
  private async uploadNew(file: File): Promise<string | null> {
    const mapId = await this.ensureMap();
    if (!mapId) {
      return null;
    }

    let imageId: string;
    try {
      const image = await this.images.upload(file, 'combat_map', { keepSize: true });
      imageId = image.id;
    } catch (error) {
      console.error(error);
      return null;
    }

    const { error: settingsError } = await this.api.from('image_map_settings').insert({ image_id: imageId });
    const { error } = settingsError
      ? { error: settingsError }
      : await this.api.from('combat_maps')
        .update({ image_id: imageId, updated_at: new Date().toISOString() })
        .eq('id', mapId);
    if (!this.ok(error)) {
      // Nothing points at the new image; do not leave it behind.
      await this.images.delete(imageId).catch(deleteError => console.error(deleteError));
      return null;
    }
    return imageId;
  }


  /** Tags the map as a map of the place; already tagged counts as done. */
  private async tagWithPlace(imageId: string, placeId: string): Promise<boolean> {
    try {
      await this.images.link(imageId, 'place', placeId, 'map');
      return true;
    } catch (error: any) {
      return error?.code === '23505';
    }
  }


  /** Back to the blank area. Tokens keep their positions; the image stays in the gallery. */
  async removeImage(): Promise<boolean> {
    const mapId = await this.ensureMap();
    if (!mapId) {
      return false;
    }
    const { error } = await this.api.from('combat_maps')
      .update({ image_id: null, updated_at: new Date().toISOString() })
      .eq('id', mapId);
    return this.ok(error);
  }


  /** The running session's map row, created on first use (GM only). */
  private async ensureMap(): Promise<string | null> {
    const sessionId = await this.combat.ensureActiveSession();
    if (!sessionId) {
      return null;
    }
    const { error: insertError } = await this.api.from('combat_maps')
      .upsert({ combat_session_id: sessionId }, { onConflict: 'combat_session_id', ignoreDuplicates: true });
    if (!this.ok(insertError)) {
      return null;
    }
    const { data, error } = await this.api.from('combat_maps')
      .select('id').eq('combat_session_id', sessionId).single() as { data: any; error: any };
    return this.ok(error) ? data.id : null;
  }


  private async currentImageId(mapId: string): Promise<string | null> {
    const { data } = await this.api.from('combat_maps').select('image_id').eq('id', mapId).single() as { data: any; error: any };
    return data?.image_id ?? null;
  }


  private ok(error: { message: string } | null): boolean {
    if (error) {
      console.error(error);
      return false;
    }
    return true;
  }


  private transform(row: any): CombatMap {
    const image = row.map_image ?? null;
    const hasImage = !!image?.storage_path && image.width > 0 && image.height > 0;
    // Rendered at its own width: converted to WebP, never resized, so the
    // image still matches the map's coordinate space. A map too large for the
    // renderer would fail on every load, so it is served as stored.
    const renderable = hasImage && StorageService.renderScale(image.width, image.height) === 1;
    const imageUrl = !hasImage ? null
      : renderable ? this.storage.getImageURL(image.storage_path, image.width)
      : this.storage.getPublicURL(image.storage_path);
    // One-to-one embeds come back as an object, but tolerate a list
    const settings = Array.isArray(image?.image_map_settings) ? image.image_map_settings[0] : image?.image_map_settings;
    const grid = hasImage ? settings ?? {} : row;
    return {
      id: row.id,
      imageUrl,
      imageId: hasImage ? image.id : null,
      imagePath: hasImage ? image.storage_path : null,
      size: hasImage ? { width: image.width, height: image.height } : BLANK_MAP,
      grid: {
        enabled: grid.grid_enabled ?? DEFAULT_GRID.enabled,
        size: grid.grid_size ?? DEFAULT_GRID.size,
        offsetX: grid.grid_offset_x ?? DEFAULT_GRID.offsetX,
        offsetY: grid.grid_offset_y ?? DEFAULT_GRID.offsetY,
      },
    };
  }
}
