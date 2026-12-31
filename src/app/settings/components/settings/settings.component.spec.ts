import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';

import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';

import { AccountService } from '../../../core/services/account.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { CampaignService } from '../../../overview/services/campaign.service';
import { RulesService } from '../../../rules/services/rules.service';
import { AuthService } from '../../../core/services/auth.service';
import { TextSizeService } from '../../../core/services/text-size.service';
import { ToastService } from '../../../core/services/toast.service';
import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { SharedModule } from '../../../shared/shared.module';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let toast: { show: jasmine.Spy };
  let connected$: BehaviorSubject<boolean>;
  let spotify: { enabled: boolean; connected$: BehaviorSubject<boolean>; connect: jasmine.Spy; disconnect: jasmine.Spy };

  let account: { rename: jasmine.Spy };
  let campaigns: { getCampaignInfo: () => any; store: jasmine.Spy };
  let text: { size: any; set: jasmine.Spy };

  async function setup(enabled: boolean, connected: boolean, isGM = true) {
    toast = { show: jasmine.createSpy('show') };
    connected$ = new BehaviorSubject(connected);
    spotify = {
      enabled,
      connected$,
      connect: jasmine.createSpy('connect').and.resolveTo(),
      disconnect: jasmine.createSpy('disconnect').and.resolveTo(),
    };
    text = { size: signal(18), set: jasmine.createSpy('set').and.resolveTo(true) };
    account = { rename: jasmine.createSpy('rename').and.resolveTo(true) };
    campaigns = { getCampaignInfo: () => of({ id: 'c', name: 'Isidas Hoffnung' }), store: jasmine.createSpy('store').and.resolveTo({ success: true }) };
    await TestBed.configureTestingModule({
      declarations: [SettingsComponent],
      imports: [SharedModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideRouter([]),
        { provide: AccountService, useValue: account },
        { provide: CampaignService, useValue: campaigns },
        { provide: NavigationService, useValue: { setPageLabel: () => {} } },
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.resolve({ edition: 4 }) } },
        { provide: SpotifyAuthService, useValue: spotify },
        { provide: TextSizeService, useValue: text },
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { user$: of({ id: 'u', name: 'Renon', email: 'renon@example.org', isGM }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el().querySelectorAll('button.te-btn')).find(b => b.textContent?.trim() === text) as HTMLButtonElement | undefined;

  it('says Spotify is not set up when disabled', async () => {
    await setup(false, false);
    expect(el().textContent).toContain('Spotify ist für diese Kampagne nicht eingerichtet.');
    expect(button('Spotify verbinden')).toBeUndefined();
  });

  it('connects when not connected', async () => {
    await setup(true, false);
    button('Spotify verbinden')!.click();
    expect(spotify.connect).toHaveBeenCalled();
  });

  it('shows the connection and disconnects', async () => {
    await setup(true, true);
    expect(el().textContent).toContain('Verbunden');
    expect(el().textContent).toContain('spotify.com');
    button('Trennen')!.click();
    expect(spotify.disconnect).toHaveBeenCalled();
  });

  it('offers reconnecting when connected', async () => {
    await setup(true, true);
    button('Neu verbinden')!.click();
    expect(spotify.connect).toHaveBeenCalled();
  });

  it('shows a toast when disconnecting fails', async () => {
    await setup(true, true);
    spotify.disconnect.and.rejectWith(new SpotifyError('failed'));
    await fixture.componentInstance.disconnect();
    expect(toast.show).toHaveBeenCalledWith('Spotify hat nicht geantwortet');
    expect(fixture.componentInstance.busy()).toBeFalse();
  });

  it('shows a toast when connecting fails', async () => {
    await setup(true, false);
    spotify.connect.and.rejectWith(new Error('boom'));
    await fixture.componentInstance.connect();
    expect(toast.show).toHaveBeenCalledWith('Spotify hat nicht geantwortet');
  });

  it('lets everyone pick the text size', async () => {
    await setup(true, false, false);
    const chips = Array.from(el().querySelectorAll<HTMLButtonElement>('.te-chip'));
    expect(chips.map(chip => [chip.textContent, chip.getAttribute('aria-pressed')])).toEqual([['Normal', 'false'], ['Groß', 'true']]);
    chips[0].click();
    expect(text.set).toHaveBeenCalledOnceWith(16);
    expect(toast.show).not.toHaveBeenCalled();
    text.set.and.resolveTo(false);
    await fixture.componentInstance.setTextSize(16);
    expect(toast.show).toHaveBeenCalledWith('Textgröße konnte nicht gespeichert werden.');
  });

  it('shows players their account only', async () => {
    await setup(true, false, false);
    expect(Array.from(el().querySelectorAll('h2')).map(h => h.textContent!.trim())).toEqual(['Konto  Abmelden']);
    expect(el().textContent).toContain('renon@example.org');
    expect(el().textContent).not.toContain('Spotify');
    expect(el().querySelector('app-member-table')).toBeNull();
  });

  const submitName = async (id: string, value: string) => {
    fixture.detectChanges();
    const field = el().querySelector<HTMLInputElement>('#' + id)!;
    field.value = value;
    field.form!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('renames the user in place, trimmed; an empty or refused name stays open with its error', async () => {
    await setup(true, false, false);
    el().querySelector<HTMLButtonElement>('[aria-label="Anzeigename bearbeiten"]')!.click();
    await submitName('account-name', '  ');
    expect(account.rename).not.toHaveBeenCalled();
    expect(el().querySelector('.te-error')!.textContent).toContain('nicht leer');
    account.rename.and.resolveTo(false);
    await submitName('account-name', 'Neu');
    expect(el().querySelector('.te-error')!.textContent).toContain('nicht gespeichert');
    account.rename.and.resolveTo(true);
    await submitName('account-name', ' Neu ');
    expect(account.rename.calls.mostRecent().args).toEqual(['Neu']);
    expect(el().querySelector('#account-name')).toBeNull();
  });

  it('lets a GM rename the campaign', async () => {
    await setup(true, false);
    el().querySelector<HTMLButtonElement>('[aria-label="Name der Kampagne bearbeiten"]')!.click();
    await submitName('campaign-name', 'Das Achte');
    expect(campaigns.store).toHaveBeenCalledOnceWith({ name: 'Das Achte' }, 'c');
    expect(el().querySelector('app-member-table')).not.toBeNull();
  });
});
