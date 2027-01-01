import { TestBed } from '@angular/core/testing';

import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';
import { AccountService } from './account.service';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

describe('AccountService', () => {
  let api: { from: jasmine.Spy; login: jasmine.Spy; updatePassword: jasmine.Spy };
  let service: AccountService;

  beforeEach(() => {
    spyOn(console, 'error');
    api = {
      from: jasmine.createSpy('from').and.returnValue(createMockQueryBuilder({ data: [{ id: 'u' }] })),
      login: jasmine.createSpy('login').and.resolveTo({ error: null }),
      updatePassword: jasmine.createSpy('updatePassword').and.resolveTo({ error: null }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { user: { id: 'u', email: 'u@example.org' } } },
      ],
    });
    service = TestBed.inject(AccountService);
  });

  it('renames only the user themselves, and notices a write that changed nothing', async () => {
    expect(await service.rename('Neu')).toBeTrue();
    const builder = api.from.calls.mostRecent().returnValue;
    expect(builder.update).toHaveBeenCalledWith({ name: 'Neu' });
    expect(builder.eq).toHaveBeenCalledWith('id', 'u');
    api.from.and.returnValue(createMockQueryBuilder({ data: [] }));
    expect(await service.rename('Neu')).toBeFalse();
  });

  it('checks the current password before it sets the new one', async () => {
    expect(await service.changePassword('alt', 'neues')).toBe('ok');
    expect(api.login).toHaveBeenCalledOnceWith('u@example.org', 'alt');
    expect(api.updatePassword).toHaveBeenCalledOnceWith('neues');
  });

  it('changes nothing when the current password is wrong or cannot be checked', async () => {
    api.login.and.resolveTo({ error: { code: 'invalid_credentials' } });
    expect(await service.changePassword('falsch', 'neues')).toBe('wrong');
    api.login.and.resolveTo({ error: { code: 'over_request_rate_limit' } });
    expect(await service.changePassword('alt', 'neues')).toBe('failed');
    expect(api.updatePassword).not.toHaveBeenCalled();
  });

  it('says why the server refused the new password', async () => {
    for (const [code, result] of [['same_password', 'same'], ['weak_password', 'weak'], ['other', 'failed']] as const) {
      api.updatePassword.and.resolveTo({ error: { code } });
      expect(await service.changePassword('alt', 'neues')).toBe(result);
    }
    api.updatePassword.and.rejectWith(new Error('offline'));
    expect(await service.changePassword('alt', 'neues')).toBe('failed');
  });
});
