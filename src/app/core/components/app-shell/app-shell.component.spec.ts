import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, RouterModule, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { AppShellComponent } from './app-shell.component';
import { AuthService } from '../../services/auth.service';
import { LiveSessionService, LiveSession } from '../../services/live-session.service';
import { NavigationService } from '../../services/navigation.service';
import { PanelService } from '../../services/panel.service';
import { CampaignService } from '../../../overview/services/campaign.service';
import { ToastService } from '../../services/toast.service';
import { withViewport } from '../../../testing/viewport';

@Component({ template: '', standalone: false })
class PageComponent {}

describe('AppShellComponent', () => {
  let fixture: ComponentFixture<AppShellComponent>;
  let element: HTMLElement;
  let loggedIn$: BehaviorSubject<boolean>;
  let user$: BehaviorSubject<any>;
  let live: ReturnType<typeof signal<LiveSession | null>>;
  let pageLabel$: BehaviorSubject<string>;
  let showBack$: BehaviorSubject<boolean>;
  let panel: PanelService;
  let router: Router;

  let toast: { show: jasmine.Spy };
  let campaignCalls = 0;

  async function render(options: { loggedIn?: boolean; isGM?: boolean; url?: string; campaignFails?: boolean } = {}) {
    toast = { show: jasmine.createSpy('show') };
    campaignCalls = 0;
    loggedIn$ = new BehaviorSubject(options.loggedIn ?? true);
    user$ = new BehaviorSubject<any>(options.loggedIn === false ? null : { id: 'u1', name: 'Gordon', isGM: !!options.isGM });
    live = signal<LiveSession | null>(null);
    pageLabel$ = new BehaviorSubject('Personen');
    showBack$ = new BehaviorSubject(false);
    await TestBed.configureTestingModule({
      declarations: [AppShellComponent, PageComponent],
      imports: [RouterModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideRouter([{ path: '**', component: PageComponent }]),
        { provide: AuthService, useValue: { user$, isLoggedIn: () => loggedIn$ } },
        { provide: LiveSessionService, useValue: { live } },
        { provide: NavigationService, useValue: { pageLabel$, showBackButton$: showBack$, navigateBack: jasmine.createSpy('navigateBack') } },
        { provide: CampaignService, useValue: { getCampaignInfo: jasmine.createSpy('getCampaignInfo').and.callFake(() => campaignCalls++ === 0 && options.campaignFails ? throwError(() => new Error('network')) : of({ name: 'Das Achte' })) } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    await router.navigateByUrl(options.url ?? '/people');
    panel = TestBed.inject(PanelService);
    fixture = TestBed.createComponent(AppShellComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const text = () => element.textContent ?? '';
  const tool = (label: string) => Array.from(element.querySelectorAll<HTMLButtonElement>('.shell__tools button'))
    .find(button => button.textContent?.trim() === label);

  it('shows the player groups, Einstellungen and no GM entries', async () => {
    await render();
    const groups = Array.from(element.querySelectorAll('.shell__rail .te-label')).map(label => label.textContent?.trim());
    expect(groups).toEqual(['Spieltisch', 'Welt', 'Werkzeuge']);
    expect(text()).not.toContain('Entwürfe');
    expect(text()).toContain('Einstellungen');
  });

  it('shows Spielleitung and Einstellungen to GMs', async () => {
    await render({ isGM: true });
    expect(text()).toContain('Entwürfe');
    expect(text()).toContain('Einstellungen');
  });

  it('shows the campaign name and the user', async () => {
    await render();
    expect(element.querySelector('.shell__rail')?.textContent).toContain('Das Achte');
    expect(element.querySelector('.shell__account')?.textContent).toContain('Gordon');
  });

  it('offers Suche, Held, Würfeln, Würfe and Notizen', async () => {
    await render();
    for (const label of ['Suche', 'Held', 'Würfeln', 'Würfe', 'Notizen']) {
      expect(tool(label)).withContext(label).toBeTruthy();
    }
  });

  it('opens a tool and marks its button', async () => {
    await render();
    tool('Würfeln')!.click();
    fixture.detectChanges();
    expect(panel.activeTool()).toBe('dice');
    expect(tool('Würfeln')!.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('app-panel')).not.toBeNull();
  });

  for (const width of [1100, 1399, 1400, 1920]) {
    it(`keeps desktop navigation and only docks from 1400px at ${width}px`, async () => {
      await render();
      panel.openTool('held');
      fixture.detectChanges();
      withViewport(width, doc => {
        expect(doc.defaultView!.innerWidth).toBe(width);
        const shell = element.querySelector('.shell')!.cloneNode(true) as HTMLElement;
        doc.body.append(shell);
        const rect = (selector: string) => shell.querySelector(selector)!.getBoundingClientRect();
        const main = rect('.shell__main');
        const side = rect('.shell__panel');
        expect(rect('.shell__rail').width).toBeGreaterThan(0);
        expect(side.width).toBeGreaterThan(0);
        expect(side.right).toBeLessThan(rect('.shell__tools').left);
        expect(rect('.shell__scrim').width > 0).toBe(width < 1400);
        shell.classList.remove('shell--panel-open');
        const closed = rect('.shell__main');
        if (width < 1400) {
          expect(side.right).toBeCloseTo(main.right, 1);
          expect(main.width).toBe(closed.width);
        } else {
          expect(side.left).toBeGreaterThan(main.right);
          expect(closed.width - main.width).toBeGreaterThanOrEqual(side.width);
        }
      });
    });
  }

  it('keeps the panel open while navigating', async () => {
    await render();
    tool('Würfe')!.click();
    await router.navigateByUrl('/places');
    fixture.detectChanges();
    expect(panel.activeTool()).toBe('rolls');
    expect(element.querySelector('app-panel')).not.toBeNull();
  });

  it('keeps an open form while navigating', async () => {
    await render();
    panel.openForm('Notiz bearbeiten', PageComponent, { id: 'n1' });
    await router.navigateByUrl('/places');
    fixture.detectChanges();
    expect(panel.content()?.title).toBe('Notiz bearbeiten');
  });

  it('shows no frame to a logged-out visitor', async () => {
    await render({ loggedIn: false, url: '/auth' });
    expect(element.querySelector('.shell')?.classList).toContain('shell--bare');
    expect(element.querySelector('.shell__rail')).toBeNull();
    expect(element.querySelector('.shell__tools')).toBeNull();
    expect(element.querySelector('.shell__tabs')).toBeNull();
  });

  it('shows no frame while logging out', async () => {
    await render({ url: '/auth/logout' });
    expect(element.querySelector('.shell')?.classList).toContain('shell--bare');
    expect(element.querySelector('.shell__rail')).toBeNull();
  });

  it('shows the Live chip linking to the running session', async () => {
    await render({ isGM: true });
    live.set({ flowId: 'f1', title: 'Tag 6' });
    fixture.detectChanges();
    const chip = element.querySelector<HTMLAnchorElement>('.shell__live')!;
    expect(chip.textContent).toContain('Live · Tag 6');
    expect(chip.getAttribute('href')).toBe('/flow/f1');
  });

  it('hides the Live chip on the running session itself', async () => {
    await render({ isGM: true, url: '/flow/f1' });
    live.set({ flowId: 'f1', title: 'Tag 6' });
    fixture.detectChanges();
    expect(element.querySelector('.shell__live')).toBeNull();
  });

  it('shows the page title, with a back button only when there is a way back', async () => {
    await render();
    expect(element.querySelector('.shell__title')?.textContent).toContain('Personen');
    expect(element.querySelector('.shell__title button')).toBeNull();
    showBack$.next(true);
    fixture.detectChanges();
    expect(element.querySelector('.shell__title button[aria-label="Zurück"]')).not.toBeNull();
  });

  for (const url of ['/notes?note=n1', '/inventory', '/projects', '/achievements', '/rules', '/drafts']) {
    it(`leaves the title to the page on ${url}`, async () => {
      await render({ url });
      expect(element.querySelector('.shell__title')).toBeNull();
    });
  }

  it('opens the nav as a sheet from the menu button', async () => {
    await render();
    (element.querySelector('button[aria-label="Menü"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element.querySelector('.shell')?.classList).toContain('shell--nav-open');
  });

  it('has phone tabs for Übersicht, Kampf, Personen, Held and Mehr', async () => {
    await render();
    const tabs = Array.from(element.querySelectorAll('.shell__tabs a, .shell__tabs button')).map(tab => tab.textContent?.trim());
    expect(tabs).toEqual(['Übersicht', 'Kampf', 'Personen', 'Held', 'Mehr']);
  });

  for (const [width, phone] of [[390, true], [800, false]] as const) {
    it(`${phone ? 'has no top bar and no Held tool' : 'keeps the top bar and Held tool'} at ${width}px`, async () => {
      await render();
      withViewport(width, doc => {
        const shell = element.querySelector('.shell')!.cloneNode(true) as HTMLElement;
        doc.body.append(shell);
        const shown = (selector: string) => shell.querySelector(selector)!.getBoundingClientRect().height > 0;
        expect(shown('.shell__top')).toBe(!phone);
        // In the Mehr sheet on phones: opened, so its tools have a size.
        shell.classList.add('shell--nav-open');
        expect(shown('.shell__tool--held')).toBe(!phone);
        expect(shown('.shell__tools .te-tool:not(.shell__tool--held)')).toBeTrue();
      });
    });
  }

  it('lines the tools in the Mehr sheet up with the tab bar on phones', async () => {
    await render();
    withViewport(390, doc => {
      const shell = element.querySelector('.shell')!.cloneNode(true) as HTMLElement;
      shell.classList.add('shell--nav-open');
      doc.body.append(shell);
      const tools = Array.from(shell.querySelectorAll<HTMLElement>('.shell__tools .te-tool'))
        .map(button => button.getBoundingClientRect()).filter(rect => rect.width > 0);
      const tabs = Array.from(shell.querySelectorAll<HTMLElement>('.shell__tabs .te-tab')).map(tab => tab.getBoundingClientRect());
      expect(shell.querySelector('.shell__tools')!.getBoundingClientRect().height)
        .toBeCloseTo(shell.querySelector('.shell__tabs')!.getBoundingClientRect().height, 0);
      tools.forEach((tool, i) => {
        expect(tool.left).withContext(`tool ${i}`).toBeCloseTo(tabs[i].left, 0);
        expect(tool.width).withContext(`tool ${i}`).toBeCloseTo(tabs[i].width, 0);
      });
    });
  });

  it('highlights the Mehr tab while its sheet is open, like an active tab', async () => {
    await render();
    const mehr = Array.from(element.querySelectorAll<HTMLButtonElement>('.shell__tabs button'))
      .find(tab => tab.textContent?.includes('Mehr'))!;
    const idle = getComputedStyle(mehr).color;
    mehr.click();
    fixture.detectChanges();
    expect(mehr.getAttribute('aria-expanded')).toBe('true');
    expect(getComputedStyle(mehr).color).not.toBe(idle);
    const held = Array.from(element.querySelectorAll<HTMLButtonElement>('.shell__tabs button'))
      .find(tab => tab.textContent?.includes('Held'))!;
    held.setAttribute('aria-pressed', 'true');
    expect(getComputedStyle(mehr).color).toBe(getComputedStyle(held).color);
  });

  for (const [width, leading] of [[390, 1.2], [1200, 1.5]] as const) {
    it(`sets body text with a line height of ${leading} at ${width}px`, () => {
      withViewport(width, doc => {
        const style = getComputedStyle(doc.body);
        expect(parseFloat(style.lineHeight) / parseFloat(style.fontSize)).toBeCloseTo(leading, 2);
        const input = doc.createElement('input');
        input.className = 'te-input';
        doc.body.append(input);
        expect(getComputedStyle(input).lineHeight).toBe(style.lineHeight);
      });
    });
  }

  it('keeps working when the campaign cannot be read', async () => {
    await render({ campaignFails: true });
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(element.querySelector('.shell__rail')).not.toBeNull();
  });

  it('isolates the page, so its overlays stay under the sheets', async () => {
    await render();
    expect(getComputedStyle(element.querySelector('.shell__main')!).isolation).toBe('isolate');
  });

  it('says why a tool does not open while a form is open', async () => {
    await render();
    panel.openForm('Notiz bearbeiten', PageComponent);
    tool('Würfeln')!.click();
    expect(panel.content()?.title).toBe('Notiz bearbeiten');
    expect(toast.show).toHaveBeenCalledWith('Erst das Formular speichern oder abbrechen.');
  });

  it('keeps the panel component while it is closed (the sounds keep playing)', async () => {
    await render();
    expect(element.querySelector('app-panel')).not.toBeNull();
  });

  it('reads the campaign again at the next sign-in after a failed fetch', async () => {
    await render({ campaignFails: true });
    loggedIn$.next(false);
    loggedIn$.next(true);
    fixture.detectChanges();
    expect(element.querySelector('.shell__campaign')?.textContent).toContain('Das Achte');
  });

  it('closes a tool, but not a form, on a tap outside the sheet', async () => {
    await render();
    tool('Würfe')!.click();
    (element.querySelector('.shell__scrim') as HTMLElement).click();
    expect(panel.content()).toBeNull();
    panel.openView('Ork', PageComponent);
    (element.querySelector('.shell__scrim') as HTMLElement).click();
    expect(panel.content()).toBeNull();
    panel.openForm('Notiz bearbeiten', PageComponent);
    (element.querySelector('button[aria-label="Menü"]') as HTMLButtonElement).click();
    (element.querySelector('.shell__scrim') as HTMLElement).click();
    fixture.detectChanges();
    expect(panel.content()?.title).toBe('Notiz bearbeiten');
    expect(element.querySelector('.shell')?.classList).not.toContain('shell--nav-open');
  });

  it('builds the phone tabs from the shared te-tab control', async () => {
    await render();
    const tabs = Array.from(element.querySelectorAll('.shell__tabs a, .shell__tabs button'));
    expect(tabs.length).toBe(5);
    for (const tab of tabs) {
      expect(tab.classList).withContext(tab.textContent ?? '').toContain('te-tab');
    }
  });

  it('marks an open form, so the panel can rise above a full-screen overlay', async () => {
    await render();
    tool('Würfe')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.shell')?.classList).not.toContain('shell--form-open');
    panel.close();
    panel.openForm('Bild bearbeiten', PageComponent);
    fixture.detectChanges();
    expect(element.querySelector('.shell')?.classList).toContain('shell--form-open');
  });

  describe('Ctrl+K', () => {
    const press = (target: EventTarget = document) => {
      const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event;
    };

    it('opens Suche, also from a text field, and does not close it again', async () => {
      await render();
      const input = document.createElement('input');
      element.appendChild(input);
      expect(press(input).defaultPrevented).toBeTrue();
      press(input);
      expect(panel.activeTool()).toBe('search');
    });

    it('does nothing when logged out or under a modal dialog', async () => {
      await render({ loggedIn: false, url: '/auth/login' });
      expect(press().defaultPrevented).toBeFalse();
      expect(panel.isOpen()).toBeFalse();
      fixture.destroy();
      TestBed.resetTestingModule();
      await render();
      const dialog = document.body.appendChild(document.createElement('dialog'));
      dialog.showModal();
      press();
      dialog.remove();
      expect(panel.isOpen()).toBeFalse();
    });
  });

  it('leaves the title to the pages that bring their own header', async () => {
    await render();
    for (const [url, own] of [['/overview', true], ['/settings', true], ['/flow', true], ['/flow/f1', true], ['/people/p1', true], ['/people', false]] as const) {
      await router.navigateByUrl(url);
      fixture.detectChanges();
      expect(!element.querySelector('.shell__title')).withContext(url).toBe(own);
    }
  });
});
