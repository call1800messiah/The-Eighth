import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterLink } from '@angular/router';

import { PersonAchievementsComponent } from './person-achievements.component';

describe('PersonAchievementsComponent', () => {
  let fixture: ComponentFixture<PersonAchievementsComponent>;

  const achievements: any[] = [
    { id: 'a1', name: 'Drachentöter', icon: 'https://example.com/a1.jpg' },
    { id: 'a2', name: 'Goldgräber', icon: null },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PersonAchievementsComponent],
      imports: [RouterLink],
      providers: [provideRouter([])],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonAchievementsComponent);
    fixture.componentRef.setInput('achievements', achievements);
    fixture.detectChanges();
  });

  it('links every achievement to its place in the list, titled with its name', () => {
    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/achievements?achievement=a1',
      '/achievements?achievement=a2',
    ]);
    expect(links.map(link => link.title)).toEqual(['Drachentöter', 'Goldgräber']);
    expect(links.map(link => link.getAttribute('aria-label'))).toEqual(['Drachentöter', 'Goldgräber']);
  });

  it('shows the icon, or the trophy when there is none', () => {
    const [first, second] = fixture.nativeElement.querySelectorAll('a');
    expect(first.querySelector('img').getAttribute('src')).toBe('https://example.com/a1.jpg');
    expect(second.querySelector('img')).toBeNull();
    expect(second.querySelector('fa-icon')).not.toBeNull();
  });
});
