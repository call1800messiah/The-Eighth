import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouterLink, provideRouter } from '@angular/router';

import { AchievementComponent } from './achievement.component';

describe('AchievementComponent', () => {
  it('shows the date, a trophy without an icon, and only names the viewer may see', () => {
    TestBed.configureTestingModule({
      declarations: [AchievementComponent],
      imports: [RouterLink],
      providers: [provideRouter([])],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(AchievementComponent);
    fixture.componentRef.setInput('user', { id: 'u', isGM: false, viewName: false });
    fixture.componentRef.setInput('achievement', {
      id: 'a', name: 'Test', description: '', icon: null, unlocked: new Date(2026, 11, 5),
      people: [{ id: 'p', name: 'Berta Geheim', owner: 'other' }, { id: 'q', name: 'Alrik Held', owner: 'u' }],
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('5. Dez. 2026');
    expect(root.querySelector('.medal app-icon')).not.toBeNull();
    expect([...root.querySelectorAll('ui-avatar')].map((avatar: any) => avatar.name)).toEqual(['Berta', 'Alrik Held']);
    expect([...root.querySelectorAll('.people a')].map(link => link.getAttribute('href'))).toEqual(['/people/p', '/people/q']);
    expect(root.querySelector('button')).toBeNull();
  });
});
