import { Injectable, inject, signal } from '@angular/core';

import { TextSize, applyTextSize, cacheTextSize, cachedTextSize } from '../text-size';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

/**
 * The signed-in user's text size. main.ts applies the one cached on this
 * device before the app renders; the user row confirms or corrects it.
 */
@Injectable({ providedIn: 'root' })
export class TextSizeService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  private readonly current = signal<TextSize>(cachedTextSize() ?? 18);
  readonly size = this.current.asReadonly();
  /** A row read before the save finished must not undo the choice. */
  private saving = false;

  constructor() {
    this.auth.user$.subscribe(user => {
      // Missing until the users table has loaded.
      if (user?.textSize && !this.saving) this.use(user.textSize);
    });
  }

  /** Applies at once; goes back to the old size and returns false when it cannot be saved. */
  async set(size: TextSize): Promise<boolean> {
    const user = this.auth.user;
    const before = this.current();
    if (!user || this.saving) return false;
    if (size === before) return true;
    this.saving = true;
    this.use(size);
    try {
      const { error } = await this.api.from('users').update({ text_size: size }).eq('id', user.id);
      if (error) throw error;
      return true;
    } catch (error) {
      console.error(error);
      this.use(before);
      return false;
    } finally {
      this.saving = false;
    }
  }

  private use(size: TextSize): void {
    this.current.set(size);
    applyTextSize(size);
    cacheTextSize(size);
  }
}
