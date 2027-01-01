import { overviewSessions } from './sessions';

describe('overviewSessions', () => {
  const now = new Date(2027, 0, 1, 20, 0);
  const flow = (id: string, date: Date, title = '', items: any[] = []): any => ({ id, date, title, items });
  const item = (type: string, id: string, order: number): any => ({ id: `i-${id}`, order, type, [`${type}Id`]: id });
  const last = flow('last', new Date(2026, 11, 14), 'Der Sturm', [
    item('note', 'n1', 0), item('person', 'p1', 1), item('quest', 'q1', 2),
    item('place', 'h1', 3), item('place', 'h2', 4), item('quest', 'q-hidden', 5),
  ]);
  const flows = [flow('later', new Date(2027, 0, 15)), flow('today', new Date(2027, 0, 1), 'Im Nebel'), last, flow('old', new Date(2026, 10, 30))];
  const targets: any[] = [
    { entityType: 'quest', entityId: 'q1', name: 'Logbuch' },
    { entityType: 'place', entityId: 'h1', name: 'Havena' },
    { entityType: 'place', entityId: 'h2', name: 'Hafen' },
    { entityType: 'person', entityId: 'p1', name: 'Rondrian Sturmfels', owner: 'other' },
    { entityType: 'note', entityId: 'n1', name: 'Fischer' },
  ];
  const gm: any = { id: 'gm', isGM: true };
  const player: any = { id: 'p', isGM: false, viewName: false };
  const picked = (list: ReturnType<typeof overviewSessions>) => list.map(session => [session.kind, session.flow.id]);
  const groups = (list: ReturnType<typeof overviewSessions>) =>
    list[0].groups.map(group => [group.type, group.items.map(entry => entry.name)]);

  it('gives a player the newest session before today', () => {
    expect(picked(overviewSessions(flows, targets, player, now))).toEqual([['last', 'last']]);
  });

  it('gives a GM the next session on top of the last one, today counting as next', () => {
    expect(picked(overviewSessions(flows, targets, gm, now))).toEqual([['next', 'today'], ['last', 'last']]);
  });

  it('groups the visible items by type in a fixed order, each in session order', () => {
    const sessions = overviewSessions(flows, targets, player, now);
    expect(groups(sessions)).toEqual([['quest', ['Logbuch']], ['place', ['Havena', 'Hafen']], ['person', ['Rondrian']], ['note', ['Fischer']]]);
    expect(sessions[0].groups[0].label).toBe('Abenteuer');
    expect(sessions[0].groups[1].items[0]).toEqual({ type: 'place', id: 'h1', name: 'Havena' });
  });

  it('shows a GM the full name of a person', () => {
    const person = overviewSessions(flows, targets, gm, now).find(session => session.kind === 'last')!.groups.find(group => group.type === 'person')!;
    expect(person.items[0].name).toBe('Rondrian Sturmfels');
  });

  it('drops empty groups and shows no items before the targets are known', () => {
    const unknown = overviewSessions(flows, null, player, now);
    expect(picked(unknown)).toEqual([['last', 'last']]);
    expect(unknown[0].groups).toEqual([]);
    expect(groups(overviewSessions(flows, [targets[0]], player, now))).toEqual([['quest', ['Logbuch']]]);
  });

  it('shows nothing when no session lies before today', () => {
    const upcoming = [flows[0], flows[1]];
    expect(overviewSessions(upcoming, targets, player, now)).toEqual([]);
    expect(picked(overviewSessions(upcoming, targets, gm, now))).toEqual([['next', 'today']]);
  });

  it('lists an entry once when the session holds it twice', () => {
    const twice = flow('twice', new Date(2026, 11, 20), '', [item('quest', 'q1', 0), item('place', 'h1', 1), item('quest', 'q1', 2)]);
    expect(groups(overviewSessions([twice], targets, player, now))).toEqual([['quest', ['Logbuch']], ['place', ['Havena']]]);
  });

  it('gives nothing before the viewer is known', () => {
    expect(overviewSessions(flows, targets, null, now)).toEqual([]);
  });
});
