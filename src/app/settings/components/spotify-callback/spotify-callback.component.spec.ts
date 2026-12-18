import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';

import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { ToastService } from '../../../core/services/toast.service';
import { SpotifyCallbackComponent } from './spotify-callback.component';

describe('SpotifyCallbackComponent', () => {
  let auth: { completeConnect: jasmine.Spy };
  let toast: { show: jasmine.Spy };
  let router: { navigate: jasmine.Spy };

  async function run(params: Record<string, string>, completeResult?: Error) {
    auth = { completeConnect: jasmine.createSpy('completeConnect') };
    if (completeResult) {
      auth.completeConnect.and.rejectWith(completeResult);
    } else {
      auth.completeConnect.and.resolveTo();
    }
    toast = { show: jasmine.createSpy('show') };
    router = { navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
    await TestBed.configureTestingModule({
      declarations: [SpotifyCallbackComponent],
      providers: [
        { provide: SpotifyAuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params) } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(SpotifyCallbackComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('completes the connection and goes to settings', async () => {
    await run({ code: 'c', state: 's' });
    expect(auth.completeConnect).toHaveBeenCalledOnceWith({ code: 'c', state: 's', error: undefined });
    expect(router.navigate).toHaveBeenCalledWith(['/settings'], { replaceUrl: true });
    expect(toast.show).not.toHaveBeenCalled();
  });

  it('toasts a SpotifyError and still goes to settings', async () => {
    await run({ code: 'c', state: 's' }, new SpotifyError('reconnect'));
    expect(toast.show).toHaveBeenCalledWith(spotifyErrorMessage('reconnect'));
    expect(router.navigate).toHaveBeenCalledWith(['/settings'], { replaceUrl: true });
  });

  it('toasts when Spotify returned an error', async () => {
    await run({ error: 'access_denied' }, new SpotifyError('failed'));
    expect(auth.completeConnect).toHaveBeenCalledWith({ code: undefined, state: undefined, error: 'access_denied' });
    expect(toast.show).toHaveBeenCalledWith('Spotify hat nicht geantwortet');
  });
});
