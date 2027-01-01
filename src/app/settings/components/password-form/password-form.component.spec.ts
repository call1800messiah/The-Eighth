import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

import { AccountService } from '../../../core/services/account.service';
import { AuthService } from '../../../core/services/auth.service';
import { PasswordFormComponent } from './password-form.component';

describe('PasswordFormComponent', () => {
  let fixture: ComponentFixture<PasswordFormComponent>;
  let changePassword: jasmine.Spy;
  let closed: jasmine.Spy;

  beforeEach(() => {
    changePassword = jasmine.createSpy('changePassword').and.resolveTo('ok');
    closed = jasmine.createSpy('closed');
    TestBed.configureTestingModule({
      declarations: [PasswordFormComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: AccountService, useValue: { changePassword } },
        { provide: AuthService, useValue: { user$: of({ email: 'u@example.org' }) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasswordFormComponent);
    fixture.componentInstance.closed.subscribe(closed);
  });

  const submit = async (current: string, next: string, repeat = next) => {
    fixture.componentInstance.form.setValue({ current, next, repeat });
    await fixture.componentInstance.save();
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.te-error')?.textContent as string | undefined;
  };

  it('changes nothing until the fields fit together', async () => {
    expect(await submit('', 'langgenug')).toContain('alle Felder');
    expect(await submit('alt', 'kurz')).toContain('mindestens 6 Zeichen');
    expect(await submit('alt', 'langgenug', 'anders')).toContain('nicht gleich');
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('changes the password and closes', async () => {
    expect(await submit('alt', 'langgenug')).toBeUndefined();
    expect(changePassword).toHaveBeenCalledOnceWith('alt', 'langgenug');
    expect(closed).toHaveBeenCalledOnceWith(true);
  });

  it('says when the current password is wrong', async () => {
    changePassword.and.resolveTo('wrong');
    expect(await submit('falsch', 'langgenug')).toContain('aktuelle Passwort');
    expect(closed).not.toHaveBeenCalled();
  });
});
