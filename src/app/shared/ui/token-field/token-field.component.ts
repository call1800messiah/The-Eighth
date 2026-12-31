import { ChangeDetectionStrategy, Component, ElementRef, computed, forwardRef, input, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';

import { IconComponent } from '../../icon/icon.component';
import { TokenSuggestion, fold, matchTokens, nearDuplicate, splitTokens } from './tokens';

interface Option {
  value: string;
  /** "7 Zauber"; empty for a new value. */
  use: string;
  similar: string | null;
  isNew: boolean;
}

/**
 * Tags with suggestions from the values in use (docs/design/components/TokenField).
 * The value is text, several tags joined with ", ". A new value is only made
 * through "… anlegen"; text left in the input makes the control invalid.
 */
@Component({
  selector: 'ui-token-field',
  imports: [IconComponent],
  templateUrl: './token-field.component.html',
  styleUrl: './token-field.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiTokenFieldComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => UiTokenFieldComponent), multi: true },
  ],
})
export class UiTokenFieldComponent implements ControlValueAccessor, Validator {
  readonly inputId = input.required<string>();
  /** The values in use, most used first. */
  readonly suggestions = input<TokenSuggestion[]>([]);
  /** Several tags; else picking one replaces the last. */
  readonly multiple = input(false);
  /** What the counts count: "Zauber". */
  readonly unit = input('');
  /** "neues Merkmal", for "„…“ als neues Merkmal anlegen". */
  readonly newLabel = input('neuen Wert');

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly value = signal('');
  protected readonly text = signal('');
  protected readonly focused = signal(false);
  private readonly closed = signal(false);
  protected readonly disabled = signal(false);
  protected readonly active = signal(-1);
  protected readonly tokens = computed(() => splitTokens(this.value(), this.multiple()));

  protected readonly options = computed((): Option[] => {
    if (!this.focused() || this.closed()) return [];
    const text = this.text().trim();
    const values = this.suggestions();
    const options = matchTokens(text, values)
      .filter(({ value }) => !this.tokens().includes(value))
      .map(({ value, count }): Option => ({
        value, use: [count, this.unit()].filter(Boolean).join(' '), similar: nearDuplicate(value, values), isNew: false,
      }));
    if (text && !this.known(text)) {
      options.push({ value: text, use: '', similar: nearDuplicate(text, values), isNew: true });
    }
    return options;
  });

  private changed: (value: string) => void = () => {};
  private validityChanged: () => void = () => {};
  protected touched: () => void = () => {};

  protected type(text: string): void {
    this.text.set(text);
    this.closed.set(false);
    // With nothing typed, Enter must not pick anything.
    this.active.set(text.trim() ? 0 : -1);
    this.validityChanged();
  }

  protected keydown(event: KeyboardEvent): void {
    const options = this.options();
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step) {
      event.preventDefault();
      this.closed.set(false);
      if (options.length) {
        this.active.update(active => active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length);
        document.getElementById(`${this.inputId()}-${this.active()}`)?.scrollIntoView?.({ block: 'nearest' });
      }
    } else if (event.key === 'Enter') {
      // Never submits the form around it.
      event.preventDefault();
      const option = options[this.active()];
      if (option) this.pick(option.value);
    } else if (event.key === ',' && this.multiple()) {
      event.preventDefault();
      this.pickKnown();
    } else if (event.key === 'Escape' && options.length) {
      event.stopPropagation();
      this.closed.set(true);
    } else if (event.key === 'Backspace' && !this.text() && this.tokens().length) {
      this.remove(this.tokens().at(-1)!);
    }
  }

  protected pick(value: string): void {
    this.type('');
    const picked = splitTokens(value, this.multiple());
    this.set(this.multiple() ? [...this.tokens(), ...picked] : picked);
    if (!this.multiple()) this.closed.set(true);
  }

  protected remove(token: string): void {
    this.set(this.tokens().filter(other => other !== token));
    this.field().nativeElement.focus();
  }

  protected blur(): void {
    this.pickKnown();
    this.focused.set(false);
    this.touched();
  }

  protected focus(): void {
    this.closed.set(false);
    this.active.set(this.text().trim() ? 0 : -1);
    this.focused.set(true);
  }

  /** Takes a value in use that was typed out in full, however it was capitalised. */
  private pickKnown(): void {
    const known = this.text().trim() && this.known(this.text());
    if (known) this.pick(known);
  }

  private known(text: string): string | undefined {
    return [...this.tokens(), ...this.suggestions().map(({ value }) => value)].find(value => value === text.trim())
      ?? this.suggestions().find(({ value }) => fold(value) !== '' && fold(value) === fold(text))?.value;
  }

  private set(tokens: string[]): void {
    this.value.set(splitTokens(tokens.join(', '), this.multiple()).join(', '));
    this.changed(this.value());
  }

  validate(): ValidationErrors | null {
    return this.text().trim() ? { pendingToken: true } : null;
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
    this.text.set('');
  }

  registerOnChange(changed: (value: string) => void): void {
    this.changed = changed;
  }

  registerOnTouched(touched: () => void): void {
    this.touched = touched;
  }

  registerOnValidatorChange(changed: () => void): void {
    this.validityChanged = changed;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
}
