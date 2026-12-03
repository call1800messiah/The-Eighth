import { AbstractControl, UntypedFormArray, UntypedFormControl, UntypedFormGroup, ValidationErrors, Validators } from '@angular/forms';
import { EnemySchema, FieldDef, RuleRef, Stats, isDice, isRecord } from '@the-eighth/stat-blocks';

import { ConfigService } from '../../core/services/config.service';
import type { RuleChoice } from '../models/enemy';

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
 * The stat block a form holds. Empty values are left out, keys the schema
 * does not know are taken over from `original`, and rule names that match a
 * rule of the field's category (ignoring case) are linked to it.
 */
export function formToStats(schema: EnemySchema, value: any, original: Stats, rules: RuleChoices): Stats {
  const known = new Set(schema.fields.map((f) => f.key));
  const stats: Stats = {};
  for (const [key, kept] of Object.entries(original ?? {})) {
    if (!known.has(key)) stats[key] = kept;
  }
  return { ...stats, ...readGroup(schema.fields, value ?? {}, rules) };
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
  const required = !field.optional ? [Validators.required] : [];
  switch (field.type) {
    case 'number':
      return new UntypedFormControl(typeof value === 'number' ? value : null, required);
    case 'dice':
      return new UntypedFormControl(typeof value === 'string' ? value : '', [...required, diceValidator]);
    case 'text':
    case 'enum':
      return new UntypedFormControl(typeof value === 'string' ? value : '', required);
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

function readGroup(fields: FieldDef[], value: Record<string, any>, rules: RuleChoices): Stats {
  const stats: Stats = {};
  for (const field of fields) {
    const read = readField(field, value[field.key], rules);
    if (read !== undefined) stats[field.key] = read;
  }
  return stats;
}

function readField(field: FieldDef, raw: any, rules: RuleChoices): unknown {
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
      const choices = rules[field.key] ?? [];
      const refs = splitList(raw).map((name): RuleRef => {
        const rule = choices.find((c) => c.name.toLowerCase() === name.toLowerCase());
        return rule ? { ruleId: rule.id, name: rule.name } : { name };
      });
      return refs.length ? refs : undefined;
    }
    case 'group': {
      if (field.repeat) {
        const items = (Array.isArray(raw) ? raw : [])
          .map((item) => ({ id: item?.id, ...readGroup(field.fields ?? [], item ?? {}, rules) }));
        return items.length ? items : undefined;
      }
      const nested = readGroup(field.fields ?? [], raw ?? {}, rules);
      return Object.keys(nested).length ? nested : undefined;
    }
  }
}

function splitList(raw: unknown): string[] {
  return typeof raw === 'string' ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
}
