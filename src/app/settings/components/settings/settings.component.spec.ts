import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { SharedModule } from '../../../shared/shared.module';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let toast: { show: jasmine.Spy };
  let connected$: BehaviorSubject<boolean>;
  let spotify: { enabled: boolean; connected$: BehaviorSubject<boolean>; connect: jasmine.Spy; disconnect: jasmine.Spy };

  async function setup(enabled: boolean, connected: boolean, isGM = true) {
    toast = { show: jasmine.createSpy('show') };
    connected$ = new BehaviorSubject(connected);
    spotify = {
      enabled,
      connected$,
      connect: jasmine.createSpy('connect').and.resolveTo(),
      disconnect: jasmine.createSpy('disconnect').and.resolveTo(),
    };
    await TestBed.configureTestingModule({
      declarations: [SettingsComponent],
      imports: [SharedModule],
      providers: [
        { provide: SpotifyAuthService, useValue: spotify },
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { user$: of({ id: 'u', isGM }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el().querySelectorAll('button.btn')).find(b => b.textContent?.trim() === text) as HTMLButtonElement | undefined;

  it('says Spotify is not set up when disabled', async () => {
    await setup(false, false);
    expect(el().textContent).toContain('Spotify ist für diese Kampagne nicht eingerichtet.');
    expect(el().querySelector('button')).toBeNull();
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
    expect(fixture.componentInstance.busy).toBeFalse();
  });

  it('shows a toast when connecting fails', async () => {
    await setup(true, false);
    spotify.connect.and.rejectWith(new Error('boom'));
    await fixture.componentInstance.connect();
    expect(toast.show).toHaveBeenCalledWith('Spotify hat nicht geantwortet');
  });

  it('hides the Spotify section from non-GMs', async () => {
    await setup(true, false, false);
    expect(el().textContent).not.toContain('Spotify verbinden');
    expect(el().querySelector('button')).toBeNull();
  });
});
