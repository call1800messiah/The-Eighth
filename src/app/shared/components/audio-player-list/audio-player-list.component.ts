import { Component, OnInit, ChangeDetectionStrategy, inject, signal } from '@angular/core';

import { StorageService } from '../../../core/services/storage.service';

export interface SoundClip {
  url: string;
  name: string;
}

/** "audio/Sturm_auf_See.mp3" → "Sturm auf See". */
export function clipName(path: string): string {
  const file = path.split('/').pop() ?? path;
  return file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || file;
}

/** The Sounds tool: every clip in the bucket's audio folder, by name. */
@Component({
  selector: 'app-audio-player-list',
  templateUrl: './audio-player-list.component.html',
  styleUrls: ['./audio-player-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class AudioPlayerListComponent implements OnInit {
  private storage = inject(StorageService);

  /** Null while the folder is being read. */
  readonly clips = signal<SoundClip[] | null>(null);
  readonly failed = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      const files = await this.storage.listFiles('audio');
      this.clips.set(files
        .map(file => ({ url: this.storage.getPublicURL(file), name: clipName(file) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de')));
    } catch (error) {
      console.error(error);
      this.failed.set(true);
    }
  }
}
