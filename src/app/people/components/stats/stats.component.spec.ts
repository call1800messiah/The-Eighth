import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { StatsComponent } from './stats.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { dsa4 } from '../../../../../libs/stat-blocks/testing/dsa4';

describe('StatsComponent', () => {
  let component: StatsComponent;
  let fixture: ComponentFixture<StatsComponent>;
  let auth: { user: any };

  beforeEach(async () => {
    // AuthService emits the session user before the users table has loaded,
    // so isGM is missing at first; the sidebar creates this component then.
    auth = { user: { id: 'gm-1' } };
    await TestBed.configureTestingModule({
      declarations: [StatsComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: AuthService, useValue: auth },
        { provide: EnemySchemaService, useValue: { getSchema: () => Promise.resolve(dsa4) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(StatsComponent);
    component = fixture.componentInstance;
    component.person$ = of({ id: 'p1', name: 'Test', owner: 'user-2' } as any);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not let a non-owner edit', () => {
    expect(component.isOwnerOrCan('editStats')).toBeFalse();
  });

  it('lets a GM edit once the GM role arrives after creation', () => {
    auth.user = { id: 'gm-1', isGM: true };
    expect(component.isOwnerOrCan('editStats')).toBeTrue();
  });

  it('shows combat stats from an enemy with the stat block', async () => {
    component.person$ = of({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4/5/20' } } as any);
    component.ngOnInit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const block = fixture.nativeElement.querySelector('app-stat-block');
    expect(block).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Kampfwerte');
  });

  it('shows no combat stats section without combat stats', async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-stat-block')).toBeNull();
  });

  describe('attacks', () => {
    async function render(person: any, user: any) {
      auth.user = user;
      component.person$ = of(person);
      component.ngOnInit();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    it('shows the edit button to the owner', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4' } }, { id: 'user-2' });
      expect(fixture.nativeElement.querySelector('.edit-attacks')).not.toBeNull();
    });

    it('shows the edit button to a GM', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4' } }, { id: 'gm-1', isGM: true });
      expect(fixture.nativeElement.querySelector('.edit-attacks')).not.toBeNull();
    });

    it('hides the edit button from another player', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4' } }, { id: 'user-3' });
      expect(fixture.nativeElement.querySelector('.edit-attacks')).toBeNull();
    });

    it('shows the Kampfwerte box without combat stats when the schema has attacks', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: null }, { id: 'user-2' });
      expect(fixture.nativeElement.textContent).toContain('Kampfwerte');
      expect(fixture.nativeElement.querySelector('app-stat-block')).toBeNull();
    });

    it('shows no empty Kampfwerte box to a viewer who cannot edit', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: null }, { id: 'user-3' });
      expect(fixture.nativeElement.querySelector('.combat-stats')).toBeNull();
    });

    it('shows no box and no button when the game system has no schema', async () => {
      (TestBed.inject(EnemySchemaService) as any).getSchema = () => Promise.resolve(null);
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: null }, { id: 'user-2' });
      expect(fixture.nativeElement.querySelector('.combat-stats')).toBeNull();
      expect(fixture.nativeElement.querySelector('.edit-attacks')).toBeNull();
    });
  });
});
