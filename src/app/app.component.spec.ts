import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed, waitForAsync } from '@angular/core/testing';

import { TextSizeService } from './core/services/text-size.service';
import { AppComponent } from './app.component';
import { environment } from '../environments/environment';

describe('AppComponent', () => {
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: TextSizeService, useValue: {} }],
      declarations: [AppComponent],
    }).compileComponents();
  }));

  it('renders the shell and the toasts', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('app-shell')).not.toBeNull();
    expect(element.querySelector('app-toast')).not.toBeNull();
  });

  it('sets the tenant body class', () => {
    TestBed.createComponent(AppComponent);
    expect(document.body.classList).toContain(environment.tenant);
  });
});
