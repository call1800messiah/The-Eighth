import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';

import { MarkdownComponent } from './markdown.component';
import { LookupService } from '../../../core/services/lookup.service';
import { MentionService } from '../../../core/services/mention.service';
import { SpotifyService } from '../../../core/services/spotify/spotify.service';
import { SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { ToastService } from '../../../core/services/toast.service';

const ID = '11111111-1111-4111-8111-111111111111';

describe('MarkdownComponent', () => {
  let fixture: ComponentFixture<MarkdownComponent>;
  let router: any;
  let lookup: { open: jasmine.Spy };
  let mentions: any;
  let spotify: any;
  let connected: BehaviorSubject<boolean>;
  let toast: any;

  beforeEach(async () => {
    router = { navigateByUrl: jasmine.createSpy('navigateByUrl') };
    lookup = { open: jasmine.createSpy('open') };
    mentions = {
      resolve: jasmine.createSpy('resolve').and.returnValue(of(() => ({ state: 'visible', name: 'Alrik von Gareth' }))),
    };
    connected = new BehaviorSubject<boolean>(false);
    spotify = {
      connected$: connected.asObservable(),
      play: jasmine.createSpy('play').and.resolveTo(),
      queue: jasmine.createSpy('queue').and.resolveTo(),
    };
    toast = { show: jasmine.createSpy('show') };
    await TestBed.configureTestingModule({
      imports: [MarkdownComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: LookupService, useValue: lookup },
        { provide: MentionService, useValue: mentions },
        { provide: SpotifyService, useValue: spotify },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(MarkdownComponent);
  });

  function render(text: string): HTMLElement {
    fixture.componentInstance.text = text;
    fixture.componentInstance.ngOnChanges();
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('renders Markdown', () => {
    expect(render('**fett**').querySelector('strong').textContent).toBe('fett');
  });

  it('renders before the Spotify connection is known', () => {
    spotify.connected$ = new Subject<boolean>();
    fixture = TestBed.createComponent(MarkdownComponent);
    expect(render('**fett**').querySelector('strong')?.textContent).toBe('fett');
  });

  it('does not resolve when there are no mentions', () => {
    render('nur Text');
    expect(mentions.resolve).not.toHaveBeenCalled();
  });

  it('shows mentions with their current name', () => {
    const link = render(`[Alrik](mention:person/${ID})`).querySelector('a.mention');
    expect(link.textContent).toBe('Alrik von Gareth');
  });

  it('opens a mention in the lookup panel and keeps the click from the parent', () => {
    const parentClick = jasmine.createSpy('parentClick');
    const el = render(`[Alrik](mention:person/${ID})`);
    el.parentElement?.addEventListener('click', parentClick);
    (el.querySelector('a.mention') as HTMLElement).click();
    expect(lookup.open).toHaveBeenCalledOnceWith({ type: 'person', id: ID, name: 'Alrik von Gareth' }, { extend: false });
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(parentClick).not.toHaveBeenCalled();
  });

  /** Clicks a mention inside a <tag>. */
  function clickInside(tag: string, init: MouseEventInit = {}): MouseEvent {
    const el = render(`[Alrik](mention:person/${ID})`);
    document.createElement(tag).appendChild(el);
    const link = el.querySelector('a.mention')!;
    // Without an address the browser cannot follow a click that is left to it.
    if (init.ctrlKey || init.metaKey) link.removeAttribute('href');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    link.dispatchEvent(click);
    return click;
  }

  it('extends the trail from inside the panel', () => {
    clickInside('app-lookup-panel');
    expect(lookup.open.calls.mostRecent().args[1]).toEqual({ extend: true });
  });

  it('goes to the page from the lightbox, which covers the panel', () => {
    clickInside('app-lightbox');
    expect(lookup.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith(`/people/${ID}`);
  });

  it('leaves Ctrl+click and Cmd+click to the browser', () => {
    expect(clickInside('div', { ctrlKey: true }).defaultPrevented).toBeFalse();
    expect(clickInside('div', { metaKey: true }).defaultPrevented).toBeFalse();
    expect(lookup.open).not.toHaveBeenCalled();
  });

  it('leaves other links to the browser but keeps the click from the parent', () => {
    const el = render('[Wiki](https://example.com)');
    const parentClick = jasmine.createSpy('parentClick');
    el.parentElement?.addEventListener('click', parentClick);
    const link = el.querySelector('a') as HTMLAnchorElement;
    // Do not actually open a tab during the test.
    link.addEventListener('click', event => event.preventDefault());
    link.click();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(parentClick).not.toHaveBeenCalled();
  });

  describe('Spotify chips', () => {
    const SID = '4cOdK2wGLETKBW3PvgPWqT';
    const TEXT = `[Song – Band](https://open.spotify.com/track/${SID})`;
    const flush = () => new Promise(resolve => setTimeout(resolve));

    it('shows no buttons and ignores clicks when not connected', () => {
      const el = render(TEXT);
      const parentClick = jasmine.createSpy('parentClick');
      el.parentElement?.addEventListener('click', parentClick);
      expect(el.querySelector('button')).toBeNull();
      (el.querySelector('.spotify-link') as HTMLElement).click();
      expect(spotify.play).not.toHaveBeenCalled();
      expect(parentClick).not.toHaveBeenCalled();
    });

    it('plays and queues when connected', () => {
      connected.next(true);
      const el = render(TEXT);
      (el.querySelector('[data-spotify-action="play"]') as HTMLElement).click();
      expect(spotify.play).toHaveBeenCalledWith({ kind: 'track', id: SID });
      (el.querySelector('[data-spotify-action="queue"]') as HTMLElement).click();
      expect(spotify.queue).toHaveBeenCalledWith({ kind: 'track', id: SID });
    });

    it('re-renders with buttons once connected', () => {
      const el = render(TEXT);
      expect(el.querySelector('button')).toBeNull();
      connected.next(true);
      fixture.detectChanges();
      expect(el.querySelector('button')).not.toBeNull();
    });

    it('shows the error as a toast', async () => {
      connected.next(true);
      spotify.play.and.rejectWith(new SpotifyError('no-device'));
      const el = render(TEXT);
      (el.querySelector('[data-spotify-action="play"]') as HTMLElement).click();
      await flush();
      expect(toast.show).toHaveBeenCalledWith('Öffne Spotify auf diesem Gerät', {});
    });

    it('links the reconnect error to the settings', async () => {
      connected.next(true);
      spotify.play.and.rejectWith(new SpotifyError('reconnect'));
      const el = render(TEXT);
      (el.querySelector('[data-spotify-action="play"]') as HTMLElement).click();
      await flush();
      expect(toast.show).toHaveBeenCalledWith('Spotify neu verbinden', { link: { label: 'Einstellungen', url: '/settings' } });
    });

    it('marks the button pending and ignores a second click meanwhile', async () => {
      connected.next(true);
      let release: () => void;
      spotify.play.and.returnValue(new Promise<void>(resolve => release = resolve));
      const el = render(TEXT);
      const button = el.querySelector('[data-spotify-action="play"]') as HTMLElement;
      button.click();
      expect(button.classList).toContain('pending');
      expect(button.getAttribute('aria-busy')).toBe('true');
      button.click();
      expect(spotify.play).toHaveBeenCalledTimes(1);
      release();
      await flush();
      expect(button.classList).not.toContain('pending');
      expect(button.hasAttribute('aria-busy')).toBeFalse();
    });
  });
});
