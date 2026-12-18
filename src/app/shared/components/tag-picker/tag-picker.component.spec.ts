import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { suggest, TagPickerComponent } from './tag-picker.component';
import { TagTarget, TagTargetService } from '../../../core/services/tag-target.service';

describe('TagPickerComponent', () => {
  const targets: TagTarget[] = [
    { entityType: 'person', entityId: 'p1', name: 'Katun' },
    { entityType: 'place', entityId: 'pl1', name: 'Velkaran-Docks' },
    { entityType: 'place', entityId: 'pl2', name: 'Brabak' },
    { entityType: 'note', entityId: 'n1', name: 'Gerücht', searchText: 'Katun wurde am Hafen gesehen' },
    { entityType: 'achievement', entityId: 'a1', name: 'Ärger im Hafen' },
  ];

  describe('suggest()', () => {
    it('matches typed words at the start of a word, names starting with them first', () => {
      expect(suggest(targets, 'kat', new Set()).map(t => t.entityId)).toEqual(['p1', 'n1']);
    });

    it('does not match inside a word', () => {
      expect(suggest(targets, 'ak', new Set())).toEqual([]);
    });

    it('needs every word, and finds words of the name after a hyphen', () => {
      expect(suggest(targets, 'velk docks', new Set()).map(t => t.entityId)).toEqual(['pl1']);
      expect(suggest(targets, 'docks', new Set()).map(t => t.entityId)).toEqual(['pl1']);
    });

    it('ignores case and accents', () => {
      expect(suggest(targets, 'arger', new Set()).map(t => t.entityId)).toEqual(['a1']);
    });

    it('leaves out excluded targets and suggests nothing for no text', () => {
      expect(suggest(targets, 'kat', new Set(['person:p1'])).map(t => t.entityId)).toEqual(['n1']);
      expect(suggest(targets, '  ', new Set())).toEqual([]);
    });
  });

  describe('component', () => {
    let fixture: ComponentFixture<TagPickerComponent>;
    let picked: TagTarget[];

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        declarations: [TagPickerComponent],
        providers: [{ provide: TagTargetService, useValue: { getTargets: () => of(targets) } }],
        schemas: [NO_ERRORS_SCHEMA],
      }).compileComponents();
      fixture = TestBed.createComponent(TagPickerComponent);
      picked = [];
      fixture.componentInstance.picked.subscribe(t => picked.push(t));
      fixture.detectChanges();
    });

    function type(text: string): HTMLInputElement {
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      return input;
    }

    it('shows suggestions and picks one by click, then clears the field', () => {
      type('kat');
      const options = fixture.nativeElement.querySelectorAll('.suggestions button');
      expect(options.length).toBe(2);
      (options[1] as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(picked.map(t => t.entityId)).toEqual(['n1']);
      expect(fixture.componentInstance.text).toBe('');
      expect(fixture.nativeElement.querySelector('.suggestions')).toBeNull();
    });

    it('suggests only the given types', () => {
      fixture.componentInstance.types = ['note'];
      type('kat');
      const options = fixture.nativeElement.querySelectorAll('.suggestions button');
      expect(options.length).toBe(1);
      expect(options[0].textContent).toContain('Gerücht');
    });

    it('steps with the arrow keys and picks with Enter, without submitting a form', () => {
      const input = type('kat');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      input.dispatchEvent(enter);

      expect(picked.map(t => t.entityId)).toEqual(['n1']);
      expect(enter.defaultPrevented).toBeTrue();
    });
  });
});
