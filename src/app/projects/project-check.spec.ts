import { findSkill } from './project-check';

describe('findSkill', () => {
  const person = { skills: [{ id: 'm', name: 'Magiekunde' }], spells: [{ id: 'x', name: 'Xenographus' }] } as any;

  it('finds talents and spells by name, whatever the case and spaces', () => {
    expect(findSkill(person, ' magiekunde ')?.id).toBe('m');
    expect(findSkill(person, 'Xenographus')?.id).toBe('x');
  });

  it('ignores a note in brackets, but guesses nothing else', () => {
    expect(findSkill(person, 'Magiekunde (Zauberwerkstatt)')?.id).toBe('m');
    expect(findSkill(person, 'Magiekunde & Zauber (Humus)')).toBeNull();
    expect(findSkill({}, 'Magiekunde')).toBeNull();
  });
});
