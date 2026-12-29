import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { TAG_TYPE_LABELS, TagTarget, TagTargetService, tagKey } from '../../../core/services/tag-target.service';
import type { ImageEntityType } from '../../../core/models/image';

/** How many suggestions the list shows. */
const LIMIT = 8;

/**
 * A text field that suggests what an image can be tagged with as you type,
 * and emits the one picked (click, or arrows and Enter). Only entities the
 * viewer can see are suggested.
 */
@Component({
  selector: 'app-tag-picker',
  imports: [AsyncPipe],
  templateUrl: './tag-picker.component.html',
  styleUrls: ['./tag-picker.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class TagPickerComponent {
  private tagTargets = inject(TagTargetService);

  @Input() inputId = 'tag-picker';
  @Input() label = 'Markierung hinzufügen';
  /** `type:id` keys not to suggest, e.g. the tags already set. */
  @Input() set exclude(keys: string[] | null) {
    this.exclude$.next(new Set(keys ?? []));
  }
  /** Suggest only these types, e.g. places; all when null. */
  @Input() set types(types: ImageEntityType[] | null) {
    this.types$.next(types);
  }
  @Output() picked = new EventEmitter<TagTarget>();

  typeLabels = TAG_TYPE_LABELS;
  text = '';
  active = 0;
  private text$ = new BehaviorSubject('');
  private exclude$ = new BehaviorSubject<Set<string>>(new Set());
  private types$ = new BehaviorSubject<ImageEntityType[] | null>(null);
  suggestions$: Observable<TagTarget[]> = combineLatest([this.tagTargets.getTargets(), this.text$, this.exclude$, this.types$]).pipe(
    map(([targets, text, exclude, types]) =>
      suggest(types ? targets.filter(t => types.includes(t.entityType)) : targets, text, exclude)),
  );


  textChanged(text: string): void {
    this.text = text;
    this.active = 0;
    this.text$.next(text);
  }


  keydown(event: KeyboardEvent, suggestions: TagTarget[]): void {
    if (event.key === 'ArrowDown' && suggestions.length) {
      this.active = (this.active + 1) % suggestions.length;
      event.preventDefault();
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      this.active = (this.active - 1 + suggestions.length) % suggestions.length;
      event.preventDefault();
    } else if (event.key === 'Enter') {
      // Never submits a surrounding form
      event.preventDefault();
      if (suggestions[this.active]) {
        this.pick(suggestions[this.active]);
      }
    } else if (event.key === 'Escape' && this.text) {
      event.stopPropagation();
      this.textChanged('');
    }
  }


  pick(target: TagTarget): void {
    this.picked.emit(target);
    this.textChanged('');
  }


  key(target: TagTarget): string {
    return tagKey(target.entityType, target.entityId);
  }
}


/**
 * Targets in which every word typed starts a word of the name (or of the
 * further text, e.g. a note's content); names that start with the first word
 * come first.
 */
export function suggest(targets: TagTarget[], text: string, exclude: Set<string>): TagTarget[] {
  const typed = words(text);
  if (!typed.length) {
    return [];
  }
  return targets
    .filter(t => !exclude.has(tagKey(t.entityType, t.entityId)))
    .map(t => ({ t, name: normalize(t.name), all: words(`${t.name} ${t.searchText ?? ''}`) }))
    .filter(({ all }) => typed.every(w => all.some(word => word.startsWith(w))))
    .sort((a, b) => Number(!a.name.startsWith(typed[0])) - Number(!b.name.startsWith(typed[0])))
    .slice(0, LIMIT)
    .map(({ t }) => t);
}


function words(text: string): string[] {
  return normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}


function normalize(text: string): string {
  return text.toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
