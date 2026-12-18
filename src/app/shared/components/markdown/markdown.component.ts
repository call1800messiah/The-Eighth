import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, ViewEncapsulation, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { BehaviorSubject, Subscription, combineLatest, concat, of } from 'rxjs';
import { distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators';

import { MentionService } from '../../../core/services/mention.service';
import { SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { SpotifyService, spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { ToastService } from '../../../core/services/toast.service';
import { renderMarkdown } from '../../markdown/markdown-renderer';
import { extractMentions } from '../../markdown/mentions';
import { SpotifyKind } from '../../markdown/spotify-links';

/**
 * Displays a stored Markdown text: sanitized HTML, with each mention shown
 * as the viewer may see it (current name as a link, the stored label as plain
 * text, or struck through when deleted).
 */
@Component({
  selector: 'app-markdown',
  template: '<div class="markdown" [innerHTML]="html"></div>',
  styleUrls: ['./markdown.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  // The HTML is inserted at runtime, so encapsulated styles would not reach it.
  // Every rule in the stylesheet is scoped to app-markdown instead.
  encapsulation: ViewEncapsulation.None,
  standalone: false,
})
export class MarkdownComponent implements OnChanges, OnDestroy {
  private mentions = inject(MentionService);
  private router = inject(Router);
  private sanitizer = inject(DomSanitizer);
  private spotify = inject(SpotifyService);
  private toast = inject(ToastService);

  @Input() text: string | null | undefined;
  html: SafeHtml = '';
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private cdr = inject(ChangeDetectorRef);
  private spotifyEnabled = false;

  private text$ = new BehaviorSubject<string>('');
  private subscription: Subscription;

  constructor() {
    this.subscription = combineLatest([this.text$.pipe(distinctUntilChanged()), this.spotify.connected$.pipe(startWith(false), distinctUntilChanged())]).pipe(
      switchMap(([text, spotify]) => {
        this.spotifyEnabled = spotify;
        this.host.nativeElement.classList.toggle('spotify-enabled', spotify);
        const refs = extractMentions(text);
        const plain$ = of(renderMarkdown(text, undefined, { spotify }));
        if (refs.length === 0) {
          return plain$;
        }
        return concat(plain$, this.mentions.resolve(refs).pipe(map(resolve => renderMarkdown(text, resolve, { spotify }))));
      }),
    ).subscribe(html => {
      // Already sanitized by DOMPurify in renderMarkdown(); Angular's own
      // sanitizer would strip the data attributes mentions rely on.
      this.html = this.sanitizer.bypassSecurityTrustHtml(html);
      this.cdr.markForCheck();
    });
  }

  ngOnChanges() {
    this.text$.next(this.text ?? '');
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }


  /**
   * Links inside a text must not trigger the click handler of whatever the
   * text sits in (info boxes open their editor on click). Mention links
   * navigate inside the app instead of reloading it.
   */
  @HostListener('click', ['$event'])
  onClick(event: MouseEvent) {
    const target = event.target as HTMLElement | null;
    const chip = target?.closest?.('.spotify-link') as HTMLElement | null;
    if (chip) {
      event.stopPropagation();
      const button = target.closest('[data-spotify-action]') as HTMLElement | null;
      if (button && this.spotifyEnabled) {
        this.runSpotify(button, chip);
      }
      return;
    }
    const link = target?.closest?.('a');
    if (!link) {
      return;
    }
    event.stopPropagation();
    const isMention = link.hasAttribute('data-mention-type');
    const plainClick = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
    if (isMention && plainClick) {
      event.preventDefault();
      this.router.navigateByUrl(link.getAttribute('href'));
    }
  }

  private async runSpotify(button: HTMLElement, chip: HTMLElement) {
    if (button.classList.contains('pending')) {
      return;
    }
    const ref = { kind: chip.getAttribute('data-spotify-kind') as SpotifyKind, id: chip.getAttribute('data-spotify-id') };
    const action = button.getAttribute('data-spotify-action');
    button.classList.add('pending');
    try {
      await (action === 'queue' ? this.spotify.queue(ref) : this.spotify.play(ref));
    } catch (error) {
      const code = error instanceof SpotifyError ? error.code : 'failed';
      this.toast.show(spotifyErrorMessage(code), code === 'reconnect' ? { link: { label: 'Einstellungen', url: '/settings' } } : {});
    } finally {
      button.classList.remove('pending');
    }
  }
}
