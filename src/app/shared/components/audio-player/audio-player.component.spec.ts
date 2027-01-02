import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { AudioPlayerComponent } from './audio-player.component';

describe('AudioPlayerComponent', () => {
  let component: AudioPlayerComponent;
  let fixture: ComponentFixture<AudioPlayerComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ AudioPlayerComponent ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(AudioPlayerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('stops playing when it is removed (e.g. on sign-out)', () => {
    const pause = spyOn(HTMLMediaElement.prototype, 'pause');
    fixture.destroy();
    expect(pause).toHaveBeenCalled();
  });

  it('plays on a tap and stops and rewinds on the next', () => {
    const play = spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());
    const pause = spyOn(HTMLMediaElement.prototype, 'pause');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

    button.click();
    fixture.detectChanges();
    expect(play).toHaveBeenCalled();
    expect(button.getAttribute('aria-pressed')).toBe('true');

    button.click();
    fixture.detectChanges();
    expect(pause).toHaveBeenCalled();
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});
