import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { AudioPlayerListComponent, clipName } from './audio-player-list.component';
import { StorageService } from '../../../core/services/storage.service';

describe('AudioPlayerListComponent', () => {
  let fixture: ComponentFixture<AudioPlayerListComponent>;

  async function setup(files: string[] | Error) {
    await TestBed.configureTestingModule({
      declarations: [AudioPlayerListComponent],
      providers: [{
        provide: StorageService,
        useValue: { listFiles: () => files instanceof Error ? Promise.reject(files) : Promise.resolve(files), getPublicURL: (path: string) => `https://files/${path}` },
      }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(AudioPlayerListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('lists the clips by name', async () => {
    await setup(['audio/Sturm_auf_See.mp3', 'audio/boot-knarrt.ogg']);
    expect(fixture.componentInstance.clips()).toEqual([
      { url: 'https://files/audio/boot-knarrt.ogg', name: 'boot knarrt' },
      { url: 'https://files/audio/Sturm_auf_See.mp3', name: 'Sturm auf See' },
    ]);
    expect(fixture.nativeElement.querySelectorAll('app-audio-player').length).toBe(2);
  });

  it('says so when no clip is stored', async () => {
    await setup([]);
    expect(fixture.nativeElement.textContent).toContain('Keine Sounds hochgeladen.');
  });

  it('says so when the folder cannot be read, instead of calling it empty', async () => {
    spyOn(console, 'error');
    await setup(new Error('denied'));
    expect(fixture.nativeElement.textContent).toContain('Die Sounds konnten nicht geladen werden.');
    expect(fixture.nativeElement.textContent).not.toContain('Keine Sounds hochgeladen.');
  });

  it('names a clip after its file', () => {
    expect(clipName('audio/Taverne.mp3')).toBe('Taverne');
    expect(clipName('audio/.mp3')).toBe('.mp3');
  });
});
