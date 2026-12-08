import { AbstractControl, UntypedFormArray, UntypedFormControl, UntypedFormGroup, ValidationErrors } from '@angular/forms';
import { EnemySchema, FieldDef, FieldError, RuleRef, Stats, isDice, isRecord } from '@the-eighth/stat-blocks';

import { ConfigService } from '../../core/services/config.service';
import type { RuleChoice } from '../models/rule-choice';

/**
 * A reactive form for a stat block, generated from the schema.
 *
 * Tags and rule references are edited as comma-separated text; numbers,
 * dice and text as single inputs; a repeatable group (attacks) as a form
 * array whose items carry a hidden id.
 */
export function buildStatsForm(schema: EnemySchema, stats: Stats): UntypedFormGroup {
  return buildGroup(schema.fields, stats ?? {});
}

/** Rules a rule_refs field can link, by field key. */
export type RuleChoices = Record<string, RuleChoice[]>;

/**
 * The stat block a form holds. Empty values are left out and keys the schema
 * does not know are taken over from `original`, at every level (an attack
 * keeps its unknown keys, matched by id). A rule name keeps the link it had
 * in `original`; otherwise a name that matches a rule of the field's
 * category (ignoring case) is linked to it.
 */
export function formToStats(schema: EnemySchema, value: any, original: Stats, rules: RuleChoices): Stats {
  return readGroup(schema.fields, value ?? {}, rules, original ?? {});
}

export function addGroupItem(field: FieldDef, array: UntypedFormArray): void {
  array.push(buildItem(field.fields ?? [], { id: ConfigService.nanoid() }));
}

export function diceValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return value === null || value === '' || isDice(value) ? null : { dice: true };
}

function buildGroup(fields: FieldDef[], values: Stats): UntypedFormGroup {
  const controls: Record<string, AbstractControl> = {};
  for (const field of fields) {
    controls[field.key] = buildControl(field, values[field.key]);
  }
  return new UntypedFormGroup(controls);
}

function buildItem(fields: FieldDef[], item: Stats): UntypedFormGroup {
  const group = buildGroup(fields, item);
  group.addControl('id', new UntypedFormControl(item['id']));
  return group;
}

function buildControl(field: FieldDef, value: unknown): AbstractControl {
  switch (field.type) {
    case 'number':
      return new UntypedFormControl(typeof value === 'number' ? value : null);
    case 'dice':
      return new UntypedFormControl(typeof value === 'string' ? value : '', diceValidator);
    case 'text':
    case 'enum':
      return new UntypedFormControl(typeof value === 'string' ? value : '');
    case 'markdown':
      return new UntypedFormControl(typeof value === 'string' ? value : '');
    case 'tags':
      return new UntypedFormControl(Array.isArray(value) ? value.filter((t) => typeof t === 'string').join(', ') : '');
    case 'rule_refs':
      return new UntypedFormControl(Array.isArray(value)
        ? value.filter(isRecord).map((ref) => String(ref['name'] ?? '')).filter(Boolean).join(', ')
        : '');
    case 'group':
      if (field.repeat) {
        const items = Array.isArray(value) ? value.filter(isRecord) : [];
        return new UntypedFormArray(items.map((item) => buildItem(field.fields ?? [], item)));
      }
      return buildGroup(field.fields ?? [], isRecord(value) ? value : {});
  }
}

function readGroup(fields: FieldDef[], value: Record<string, any>, rules: RuleChoices, original: Stats): Stats {
  const known = new Set(fields.map((f) => f.key));
  const stats: Stats = {};
  for (const [key, kept] of Object.entries(original)) {
    if (!known.has(key) && key !== 'id') stats[key] = kept;
  }
  for (const field of fields) {
    const read = readField(field, value[field.key], rules, original[field.key]);
    if (read !== undefined) stats[field.key] = read;
  }
  return stats;
}

function readField(field: FieldDef, raw: any, rules: RuleChoices, original: unknown): unknown {
  switch (field.type) {
    case 'number': {
      if (raw === null || raw === undefined || raw === '') return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : raw;
    }
    case 'dice':
    case 'text':
    case 'enum':
    case 'markdown': {
      const text = typeof raw === 'string' ? (field.type === 'markdown' ? raw : raw.trim()) : '';
      return text.trim() ? text : undefined;
    }
    case 'tags': {
      const tags = splitList(raw);
      return tags.length ? tags : undefined;
    }
    case 'rule_refs': {
      const refs = readRuleRefs(raw, rules[field.key] ?? [], Array.isArray(original) ? original.filter(isRecord) : []);
      return refs.length ? refs : undefined;
    }
    case 'group': {
      if (field.repeat) {
        const before = Array.isArray(original) ? original.filter(isRecord) : [];
        const items = (Array.isArray(raw) ? raw : []).map((item) => {
          const was = before.find((b) => item?.id !== undefined && b['id'] === item.id) ?? {};
          return { id: item?.id, ...readGroup(field.fields ?? [], item ?? {}, rules, was) };
        });
        return items.length ? items : undefined;
      }
      const nested = readGroup(field.fields ?? [], raw ?? {}, rules, isRecord(original) ? original : {});
      return Object.keys(nested).length ? nested : undefined;
    }
  }
}

/**
 * Rule references from comma-separated text. A name that was linked before
 * keeps its link (so a save does not depend on the rules having loaded, or
 * on the rule's current name); a new name is linked to a matching rule.
 * Commas inside a known name do not split it.
 */
function readRuleRefs(raw: unknown, choices: RuleChoice[], before: Stats[]): RuleRef[] {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const lookup = (name: string): RuleRef | undefined => {
    const linked = before.find((ref) => typeof ref['name'] === 'string' && same(ref['name'], name)
      && typeof ref['ruleId'] === 'string' && ref['ruleId']);
    if (linked) return { ruleId: linked['ruleId'] as string, name: linked['name'] as string };
    const rule = choices.find((c) => same(c.name, name));
    if (rule) return { ruleId: rule.id, name: rule.name };
    const plain = before.find((ref) => typeof ref['name'] === 'string' && same(ref['name'], name));
    return plain ? { name: plain['name'] as string } : undefined;
  };
  const parts = typeof raw === 'string' ? raw.split(',').map((s) => s.trim()) : [];
  const refs: RuleRef[] = [];
  for (let i = 0; i < parts.length; i++) {
    let match: { ref: RuleRef; end: number } | undefined;
    for (let j = parts.length - 1; j > i && !match; j--) {
      const ref = lookup(parts.slice(i, j + 1).join(', '));
      if (ref) match = { ref, end: j };
    }
    if (match) {
      refs.push(match.ref);
      i = match.end;
    } else if (parts[i]) {
      refs.push(lookup(parts[i]) ?? { name: parts[i] });
    }
  }
  return refs;
}

function splitList(raw: unknown): string[] {
  return typeof raw === 'string' ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
}

/** The validator speaks English (it also answers Claude); the form speaks German. */
export function germanMessage(message: string): string {
  const oneOf = /^must be one of (.*)$/.exec(message);
  if (oneOf) return `muss eins von ${oneOf[1]} sein`;
  const known: Record<string, string> = {
    'is required': 'fehlt',
    'is not unique': 'ist doppelt',
    'must be a number': 'muss eine Zahl sein',
    'must be text': 'muss Text sein',
    'must be a list': 'muss eine Liste sein',
    'must be an object': 'hat die falsche Form',
    'must be { ruleId?, name }': 'hat die falsche Form',
  };
  if (message.startsWith('must be a dice expression')) return 'ist kein Würfelausdruck (z.B. 1W6+3)';
  return known[message] ?? message;
}

/** `attacks[1].tp` → `Angriffe 2: TP`. */
export function errorLabel(schema: EnemySchema, error: FieldError): string {
  const [, key, index, inner] = /^([^.[]+)(?:\[(\d+)\])?(?:\.(.+))?$/.exec(error.path) ?? [];
  const field = schema.fields.find((f) => f.key === key);
  const label = field?.label ?? key ?? '';
  const innerField = field?.fields?.find((f) => f.key === inner);
  const innerLabel = innerField?.label ?? inner;
  return [label + (index !== undefined ? ` ${Number(index) + 1}` : ''), innerLabel].filter(Boolean).join(': ');
}
