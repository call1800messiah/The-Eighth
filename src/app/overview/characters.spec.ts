import { overviewCharacters } from './characters';

describe('overviewCharacters', () => {
  const person = (name: string, owner: string, values = {}): any => ({ id: name, name, owner, pc: true, death: null, deathLegacy: null, status: 'published', ...values });
  const people = [
    person('Katun', 'p1'), person('Tau', 'p1'), person('Thalio', 'p2'), person('Said', 'gm'),
    person('Händler', 'p1', { pc: false }), person('Gefallen', 'p1', { death: { day: 1, precision: 'day' } }),
    person('Lange tot', 'p2', { deathLegacy: '1010' }), person('Entwurf', 'p1', { status: 'draft' }), person('Herrenlos', null as any),
  ];
  const users = [{ id: 'gm', name: 'SL', isGM: true }, { id: 'p1', name: 'Eins', isGM: false }, { id: 'p2', name: 'Zwei', isGM: false }] as any[];
  const list = (viewer: any) => overviewCharacters(people, users, viewer).map(({ person: { name }, player }) => [name, player]);

  it('shows a player their own living characters', () => {
    expect(list(users[1])).toEqual([['Katun', null], ['Tau', null]]);
  });

  it('shows a GM those of the players with their names, not the GMs\' own', () => {
    expect(list(users[0])).toEqual([['Katun', 'Eins'], ['Tau', 'Eins'], ['Thalio', 'Zwei']]);
  });

  it('shows nobody before the viewer is known', () => {
    expect(list(null)).toEqual([]);
  });
});
