import { overviewCharacters } from './characters';

describe('overviewCharacters', () => {
  const person = (name: string, owner: string, values = {}): any => ({ id: name, name, owner, pc: true, death: null, deathLegacy: null, status: 'published', ...values });
  const people = [
    person('Katun', 'p1'), person('Tau', 'p1'), person('Thalio', 'p2'), person('Said', 'gm'),
    person('Händler', 'p1', { pc: false }), person('Gefallen', 'p1', { death: { day: 1, precision: 'day' } }),
    person('Lange tot', 'p2', { deathLegacy: '1010' }), person('Entwurf', 'p1', { status: 'draft' }), person('Herrenlos', null as any),
    person('Von Claude', 'ai'), person('Alrik', 'gm2'),
  ];
  const users = [
    { id: 'gm', name: 'SL', isGM: true }, { id: 'p1', name: 'Eins', isGM: false }, { id: 'p2', name: 'Zwei', isGM: false },
    { id: 'ai', name: 'Claude', isGM: false, isAssistant: true }, { id: 'gm2', name: 'Co-SL', isGM: true },
  ] as any[];
  const list = (viewer: any) => overviewCharacters(people, users, viewer).map(({ person: { name }, player }) => [name, player]);

  it('shows a player their own living characters', () => {
    expect(list(users[1])).toEqual([['Katun', null], ['Tau', null]]);
  });

  it('shows a GM their own as own and everyone else\'s with the owner\'s name, all by name', () => {
    expect(list(users[0])).toEqual([['Alrik', 'Co-SL'], ['Katun', 'Eins'], ['Said', null], ['Tau', 'Eins'], ['Thalio', 'Zwei']]);
  });

  it('sorts by name whatever order the people come in', () => {
    expect(overviewCharacters([person('Zora', 'p1'), person('Äsop', 'p1'), person('Bert', 'p1')], users, users[1])
      .map(({ person: { name } }) => name)).toEqual(['Äsop', 'Bert', 'Zora']);
  });

  it('shows nobody before the viewer is known', () => {
    expect(list(null)).toEqual([]);
  });
});
