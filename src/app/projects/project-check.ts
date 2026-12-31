import type { Person } from '../people/models';
import type { ValuedRule } from '../shared/ui/values/rule-rows';

const key = (name: string) => name.trim().toLocaleLowerCase('de');

/**
 * A project names its skills in free text: the character's talent, spell or
 * liturgy of that name, or of the name without a note in brackets at the end
 * ("Magiekunde (Zauberwerkstatt)").
 */
export function findSkill(person: Pick<Person, 'skills' | 'spells' | 'liturgys'>, text: string): ValuedRule | null {
  const own: ValuedRule[] = [...(person.skills ?? []), ...(person.spells ?? []), ...(person.liturgys ?? [])];
  const named = (name: string) => own.find(rule => key(rule.name) === key(name));
  return named(text) ?? named(text.replace(/\s*\([^()]*\)\s*$/, '')) ?? null;
}
