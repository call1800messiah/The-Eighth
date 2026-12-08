import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

import { OverviewComponent } from './overview.component';
import { AddEnemiesComponent } from '../add-enemies/add-enemies.component';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { PopoverService } from '../../../core/services/popover.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('OverviewComponent', () => {
  let component: OverviewComponent;
  let fixture: ComponentFixture<OverviewComponent>;
  let user$: BehaviorSubject<any>;
  let schema$: BehaviorSubject<any>;

  const enemiesButton = () => fixture.nativeElement.querySelector('.btn-enemies') as HTMLElement | null;
  const user = (isGM: boolean) => ({ id: 'u1', email: 'a@b.c', name: 'U', isGM });

  beforeEach(async () => {
    user$ = new BehaviorSubject<any>(user(false));
    schema$ = new BehaviorSubject<any>({ fields: [] });

    await TestBed.configureTestingModule({
      declarations: [OverviewComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: EnemySchemaService, useValue: { schema$ } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    const auth = TestBed.inject(AuthService) as any;
    auth.user$ = user$;

    fixture = TestBed.createComponent(OverviewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the enemy button once the GM role arrives', () => {
    expect(enemiesButton()).toBeNull();
    user$.next(user(true));
    fixture.detectChanges();
    expect(enemiesButton()).not.toBeNull();
  });

  it('hides the enemy button for a GM without an enemy schema', () => {
    user$.next(user(true));
    schema$.next(null);
    fixture.detectChanges();
    expect(enemiesButton()).toBeNull();
    schema$.next('loading');
    fixture.detectChanges();
    expect(enemiesButton()).toBeNull();
  });

  it('opens the picker', () => {
    user$.next(user(true));
    fixture.detectChanges();
    enemiesButton()!.click();
    expect(TestBed.inject(PopoverService).showPopover)
      .toHaveBeenCalledWith('Gegner hinzufügen', AddEnemiesComponent, {});
  });
});
