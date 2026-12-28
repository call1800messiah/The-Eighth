import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, Injector, Input, OnChanges, OnDestroy, ViewEncapsulation, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { BehaviorSubject, Subscription, combineLatest, concat, of } from 'rxjs';
import { distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators';

import { LookupService } from '../../../core/services/lookup.service';
import { MentionService } from '../../../core/services/mention.service';
import { SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { SpotifyService, spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { ToastService } from '../../../core/services/toast.service';
import { renderMarkdown } from '../../markdown/markdown-renderer';
import { MentionEntityType, extractMentions } from '../../markdown/mentions';
import { SpotifyKind } from '../../markdown/spotify-links';
import { isPlainClick } from '../../utils/plain-click';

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
})
export class MarkdownComponent implements OnChanges, OnDestroy {
  private mentions = inject(MentionService);
  private injector = inject(Injector);
  private router = inject(Router);
  private sanitizer = inject(DomSanitizer);
  private spotify = inject(SpotifyService);
  private toast = inject(ToastService);

  @Input() text: string | null | undefined;
  html: SafeHtml = '';
  private cdr = inject(ChangeDetectorRef);
  private spotifyEnabled = false;

  private text$ = new BehaviorSubject<string>('');
  private subscription: Subscription;

  constructor() {
    this.subscription = combineLatest([this.text$.pipe(distinctUntilChanged()), this.spotify.connected$.pipe(startWith(false), distinctUntilChanged())]).pipe(
      switchMap(([text, spotify]) => {
        this.spotifyEnabled = spotify;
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
   * text sits in (info boxes open their editor on click). Mentions open in
   * the lookup panel, so the reader keeps their place; Ctrl, Cmd or middle
   * click opens the page. The lightbox covers the panel, so there they navigate.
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
    if (!isMention || !isPlainClick(event)) {
      return;
    }
    event.preventDefault();
    if (link.closest('app-lightbox')) {
      this.router.navigateByUrl(link.getAttribute('href'));
      return;
    }
    // Looked up on the click: texts are everywhere, most are never clicked.
    this.injector.get(LookupService).open({
      type: link.getAttribute('data-mention-type') as MentionEntityType,
      id: link.getAttribute('data-mention-id'),
      name: link.textContent,
    }, { extend: !!link.closest('app-lookup-panel') });
  }

  private async runSpotify(button: HTMLElement, chip: HTMLElement) {
    if (button.classList.contains('pending')) {
      return;
    }
    const ref = { kind: chip.getAttribute('data-spotify-kind') as SpotifyKind, id: chip.getAttribute('data-spotify-id') };
    const action = button.getAttribute('data-spotify-action');
    button.classList.add('pending');
    button.setAttribute('aria-busy', 'true');
    try {
      await (action === 'queue' ? this.spotify.queue(ref) : this.spotify.play(ref));
    } catch (error) {
      const code = error instanceof SpotifyError ? error.code : 'failed';
      this.toast.show(spotifyErrorMessage(code), code === 'reconnect' ? { link: { label: 'Einstellungen', url: '/settings' } } : {});
    } finally {
      button.classList.remove('pending');
      button.removeAttribute('aria-busy');
    }
  }
}
