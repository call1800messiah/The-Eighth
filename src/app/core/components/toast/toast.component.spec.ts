import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterLink, provideRouter } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { BehaviorSubject } from 'rxjs';

import { ToastComponent } from './toast.component';
import { Toast, ToastService } from '../../services/toast.service';

describe('ToastComponent', () => {
  let fixture: ComponentFixture<ToastComponent>;
  let toasts$: BehaviorSubject<Toast[]>;
  let toastService: { toasts$: BehaviorSubject<Toast[]>; dismiss: jasmine.Spy };

  beforeEach(async () => {
    toasts$ = new BehaviorSubject<Toast[]>([]);
    toastService = { toasts$, dismiss: jasmine.createSpy('dismiss') };
    await TestBed.configureTestingModule({
      declarations: [ToastComponent],
      imports: [FontAwesomeModule, RouterLink],
      providers: [
        provideRouter([]),
        { provide: ToastService, useValue: toastService },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ToastComponent);
    fixture.detectChanges();
  });

  const element = (): HTMLElement => fixture.nativeElement;

  it('is a polite live region', () => {
    const region = element().querySelector('[role="status"]');
    expect(region.getAttribute('aria-live')).toBe('polite');
  });

  it('renders each message', () => {
    toasts$.next([{ id: 1, message: 'eins' }, { id: 2, message: 'zwei' }]);
    fixture.detectChanges();
    const messages = Array.from(element().querySelectorAll('.toast-message')).map(m => m.textContent.trim());
    expect(messages).toEqual(['eins', 'zwei']);
  });

  it('renders the link as an in-app text link', () => {
    toasts$.next([{ id: 1, message: 'Spotify neu verbinden', link: { label: 'Einstellungen', url: '/settings' } }]);
    fixture.detectChanges();
    const link = element().querySelector('a') as HTMLAnchorElement;
    expect(link.textContent.trim()).toBe('Einstellungen');
    expect(link.classList).toContain('btn-text');
    expect(link.getAttribute('href')).toBe('/settings');
  });

  it('dismisses a toast with its close button', () => {
    toasts$.next([{ id: 7, message: 'eins' }]);
    fixture.detectChanges();
    const close = element().querySelector('button') as HTMLButtonElement;
    expect(close.classList).toContain('btn-icon');
    expect(close.classList).toContain('small');
    expect(close.classList).toContain('borderless');
    close.click();
    expect(toastService.dismiss).toHaveBeenCalledWith(7);
  });
});
