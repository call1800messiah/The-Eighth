import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy, signal } from '@angular/core';

/** One clip of the Sounds tool: plays on a tap, stops (and rewinds) on the next. */
@Component({
  selector: 'app-audio-player',
  templateUrl: './audio-player.component.html',
  styleUrls: ['./audio-player.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class AudioPlayerComponent implements OnInit, OnDestroy {
  @Input() fileUrl: string;
  @Input() name: string;
  readonly playing = signal(false);
  private audio: HTMLAudioElement;

  ngOnInit(): void {
    this.audio = new Audio(this.fileUrl);
    this.audio.addEventListener('ended', () => this.stop());
  }


  ngOnDestroy(): void {
    // A detached Audio would play on with no control left to stop it.
    this.audio?.pause();
  }


  togglePlayback(): void {
    if (this.playing()) {
      this.stop();
    } else {
      this.playing.set(true);
      this.audio.play()?.catch(() => this.playing.set(false));
    }
  }


  private stop(): void {
    this.audio.pause();
    this.audio.currentTime = 0;
    this.playing.set(false);
  }
}
