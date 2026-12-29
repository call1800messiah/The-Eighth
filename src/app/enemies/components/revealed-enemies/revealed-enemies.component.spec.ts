import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { EnemyService } from '../../services/enemy.service';
import type { RevealedEnemy } from '../../models/enemy';
import { RevealedEnemiesComponent } from './revealed-enemies.component';

describe('RevealedEnemiesComponent', () => {
  function render(enemies: Observable<RevealedEnemy[]>): HTMLElement {
    TestBed.configureTestingModule({
      declarations: [RevealedEnemiesComponent],
      providers: [{ provide: EnemyService, useValue: { getRevealedEnemies: () => enemies } }],
    });
    const fixture = TestBed.createComponent(RevealedEnemiesComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('shows image cards by category, without a link', () => {
    const element = render(of([
      { id: '1', name: 'Krakonier', category: 'Kulturschaffende', image: 'data:,' },
      { id: '2', name: 'Riffhai', category: null, image: null },
    ]));
    expect(Array.from(element.querySelectorAll('h2')).map(h => h.textContent)).toEqual(['Kulturschaffende · 1', 'Ohne Kategorie · 1']);
    expect(Array.from(element.querySelectorAll('h3')).map(h => h.textContent)).toEqual(['Krakonier', 'Riffhai']);
    expect(element.querySelectorAll('img').length).toBe(1);
    expect(element.querySelector('a, button')).toBeNull();
  });

  it('says when nothing is known yet, and when loading failed', () => {
    expect(render(of([])).textContent).toContain('Noch keine bekannten Gegner.');
    TestBed.resetTestingModule();
    spyOn(console, 'error');
    expect(render(throwError(() => new Error('no'))).querySelector('[role=alert]')).not.toBeNull();
  });
});
