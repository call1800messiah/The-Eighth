import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

import { LoginComponent } from './login.component';
import { AuthService } from '../../../core/services/auth.service';
import { CampaignService } from '../../../overview/services/campaign.service';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let auth: { login: jasmine.Spy };
  let element: HTMLElement;

  beforeEach(async () => {
    auth = { login: jasmine.createSpy('login').and.returnValue(Promise.resolve('ok')) };
    await TestBed.configureTestingModule({
      declarations: [LoginComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: CampaignService, useValue: { getCampaignInfo: () => of({ name: 'Das Achte' }) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  async function submit() {
    fixture.componentInstance.loginForm.setValue({ email: 'a@b.de', password: 'pw' });
    await fixture.componentInstance.login();
    fixture.detectChanges();
  }

  it('shows the campaign name and no error before an attempt', () => {
    expect(element.textContent).toContain('Das Achte');
    expect(element.querySelector('.te-error')).toBeNull();
    expect(element.textContent).toContain('Passwort vergessen? Die Spielleitung setzt dir ein neues.');
  });

  it('explains wrong credentials', async () => {
    auth.login.and.returnValue(Promise.resolve('invalid'));
    await submit();
    expect(element.querySelector('.te-error[role="alert"]')?.textContent).toContain('E-Mail oder Passwort stimmen nicht.');
  });

  it('explains any other failure', async () => {
    auth.login.and.returnValue(Promise.resolve('failed'));
    await submit();
    expect(element.querySelector('.te-error')?.textContent).toContain('Anmelden hat nicht geklappt. Versuch es gleich noch einmal.');
  });

  it('puts the error directly above the button', async () => {
    auth.login.and.returnValue(Promise.resolve('invalid'));
    await submit();
    const error = element.querySelector('.te-error')!;
    expect(error.nextElementSibling?.matches('button[type="submit"]')).toBeTrue();
  });

  it('signs in with the entered credentials', async () => {
    await submit();
    expect(auth.login).toHaveBeenCalledWith('a@b.de', 'pw');
  });
});
