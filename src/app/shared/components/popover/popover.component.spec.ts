import { Component, EventEmitter, NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { PopoverComponent } from './popover.component';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';

@Component({ template: '{{props.name}}' })
class TestEditor {
  props: { name: string };
  dismissPopover = new EventEmitter<boolean>();
}

describe('PopoverComponent', () => {
  let component: PopoverComponent;
  let fixture: ComponentFixture<PopoverComponent>;
  let user$: BehaviorSubject<{ id: string; isGM: boolean }>;

  beforeEach(waitForAsync(() => {
    user$ = new BehaviorSubject({ id: 'gm', isGM: true });
    TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [ PopoverComponent ],
      providers: [{ provide: AuthService, useValue: { user$ } }],
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(PopoverComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('discards the open editor and its title when the GM role is revoked', () => {
    const popover = TestBed.inject(PopoverService);
    popover.showPopover('Secret enemy', TestEditor, { name: 'Secret stats' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Secret stats');
    user$.next({ id: 'gm', isGM: false });
    fixture.detectChanges();
    expect(popover.isPopoverVisible$.value).toBeFalse();
    expect(fixture.nativeElement.textContent).not.toContain('Secret');
  });
});
