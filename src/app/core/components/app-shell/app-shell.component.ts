import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, filter, map, switchMap } from 'rxjs/operators';

import { AuthService } from '../../services/auth.service';
import { LiveSessionService } from '../../services/live-session.service';
import { LookupService } from '../../services/lookup.service';
import { NavigationService } from '../../services/navigation.service';
import { PanelService, ToolId } from '../../services/panel.service';
import { ToastService } from '../../services/toast.service';
import { CampaignService } from '../../../overview/services/campaign.service';
import { PHONE_TABS, navGroups } from '../../models/nav-groups';
import type { IconName } from '../../../shared/icon/icons';
import { environment } from '../../../../environments/environment';

interface Tool {
  id: ToolId;
  label: string;
  icon: IconName;
}

/**
 * The app frame: nav rail · main pane · right panel · tool strip. One
 * template for every screen size; app-shell.component.scss moves the parts
 * (desktop rail from 1100px, docked panel from 1400px).
 */
@Component({
  selector: 'app-shell',
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss', './app-shell.component.small.scss'],
  changeDetection: ChangeDetectionStrategy.Eager, // old pages and forms inside rely on it
  standalone: false,
})
export class AppShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly navigation = inject(NavigationService);
  protected readonly panel = inject(PanelService);
  private readonly liveSession = inject(LiveSessionService);
  private readonly campaign = inject(CampaignService);
  private readonly toast = inject(ToastService);
  private readonly lookup = inject(LookupService);

  private readonly loggedIn = toSignal(this.auth.isLoggedIn(), { initialValue: false });
  protected readonly user = toSignal(this.auth.user$, { initialValue: null });
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** No frame for logged-out visitors and the auth pages. */
  protected readonly bare = computed(() => !this.loggedIn() || this.url().startsWith('/auth'));
  protected readonly groups = computed(() => navGroups(!!this.user()?.isGM));
  protected readonly phoneTabs = PHONE_TABS;
  protected readonly campaignName = toSignal(
    this.auth.isLoggedIn().pipe(
      // Per fetch: a failure shows no name but keeps the outer stream.
      switchMap(loggedIn => loggedIn
        ? this.campaign.getCampaignInfo().pipe(catchError(() => of(null)))
        : of(null)),
      map(info => info?.name ?? ''),
    ),
    { initialValue: '' },
  );

  protected readonly live = this.liveSession.live;
  protected readonly showLive = computed(() => {
    const live = this.live();
    return !!live && this.url().split(/[?#]/)[0] !== `/flow/${live.flowId}`;
  });

  /** Converted pages bring their own header instead of the title line. */
  protected readonly ownHeader = computed(() => /^\/(people\/[^/?#]+|(overview|settings|flow|combat|enemies|places|quests|gallery|notes|inventory|projects|achievements|rules|drafts)(?![^/?#]))/.test(this.url()));
  protected readonly pageLabel = toSignal(this.navigation.pageLabel$, { initialValue: '' });
  protected readonly showBack = toSignal(this.navigation.showBackButton$, { initialValue: false });

  protected readonly tools: Tool[] = [
    { id: 'search', label: 'Suche', icon: 'search' },
    { id: 'held', label: 'Held', icon: 'id-card' },
    { id: 'dice', label: 'Würfeln', icon: 'dices' },
    { id: 'rolls', label: 'Würfe', icon: 'history' },
    ...(environment.tenantData[environment.tenant].audioFiles?.length
      ? [{ id: 'sounds' as const, label: 'Sounds', icon: 'volume-2' as const }]
      : []),
    { id: 'notes', label: 'Notizen', icon: 'notebook-pen' },
  ];

  /** Tablet and phone: the rail as a sheet (menu button, Mehr tab). */
  protected readonly navOpen = signal(false);

  constructor() {
    // Navigating closes the nav sheet, never the panel.
    this.router.events.pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(() => this.navOpen.set(false));
  }

  openTool(tool: ToolId): void {
    this.navOpen.set(false);
    if (!this.panel.openTool(tool)) {
      this.toast.show('Erst das Formular speichern oder abbrechen.');
    }
  }

  /** Ctrl+K (Cmd+K) looks something up from anywhere, also from a text field. */
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const isShortcut = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key?.toLowerCase() === 'k';
    if (!isShortcut || this.bare()) {
      return;
    }
    // Always taken from the browser, whose own Ctrl+K leaves the page.
    event.preventDefault();
    // A modal dialog or the lightbox covers the panel.
    if (document.querySelector('dialog[open], app-lightbox')) {
      return;
    }
    this.navOpen.set(false);
    this.lookup.openSearch();
  }

  toggleNav(): void {
    this.navOpen.update(open => !open);
  }

  /** A tap outside an overlay closes the nav, tools, views or rule details. */
  closeSheets(): void {
    this.navOpen.set(false);
    // A form closes only through its own buttons or the ×: its input stays.
    if (this.panel.activeTool() || ['rule', 'view'].includes(this.panel.content()?.kind) || this.panel.canDismissForm()) {
      this.panel.close();
    }
  }

  navigateBack(): void {
    this.navigation.navigateBack();
  }
}
