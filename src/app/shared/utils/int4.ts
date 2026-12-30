import { ValidatorFn, Validators } from '@angular/forms';

const INT4_MIN = -2147483648;
export const INT4_MAX = 2147483647;

/** A required whole number that fits an int4 column, optionally with a higher lower bound. */
export function int4(min = INT4_MIN): ValidatorFn[] {
  return [Validators.required, Validators.pattern(/^-?\d+$/), Validators.min(min), Validators.max(INT4_MAX)];
}
