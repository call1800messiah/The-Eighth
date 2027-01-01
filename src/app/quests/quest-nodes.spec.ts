import { questNodes, withoutDone } from './quest-nodes';

describe('questNodes', () => {
  it('shows who can see a quest to GMs only, and not on drafts', () => {
    const open = quest('x', false);
    expect(questNodes([open], true)[0].access).toBe(open);
    expect(questNodes([open], false)[0].access).toBeUndefined();
    expect(questNodes([{ ...open, status: 'draft' }], true)[0].access).toBeUndefined();
  });

  const quest = (id: string, completed = false, parent?: string, subQuests?: any[]) =>
    ({ id, name: id, type: 'main', description: 'Rettet die **Baronin**', completed, subQuests, ...(parent && { parent: { id: parent } }) }) as any;
  const b = quest('b', true, 'a');
  const c = quest('c', false, 'a');
  const quests = [quest('a', false, undefined, [b, c]), b, c];

  it('gives the GM progress over the direct sub-quests', () => {
    const [a] = questNodes(quests, true);
    expect(a.progress).toEqual({ done: 1, total: 2 });
    expect(a.meta).toBe('1 von 2');
  });

  it('can give access without progress or count, for the Übersicht', () => {
    const [a] = questNodes(quests, false, true);
    expect(a.access).toBe(quests[0]);
    expect(a.progress).toBeUndefined();
    expect(a.meta).toBeUndefined();
  });

  it('gives a player no progress and no count', () => {
    const [a] = questNodes(quests, false);
    expect(a.progress).toBeUndefined();
    expect(a.meta).toBeUndefined();
  });

  it('lets the filter find type and description, as read', () => {
    expect(questNodes(quests, false)[0].search).toEqual(['Hauptqueste', 'Rettet die Baronin']);
  });

  it('hides done quests, except on the way to an open one', () => {
    const nodes = questNodes([quest('a', true), quest('b', false, 'a'), quest('c', true, 'a'), quest('d', true)], false);
    const [a, ...rest] = withoutDone(nodes);
    expect(rest).toEqual([]);
    expect(a.children.map(n => n.id)).toEqual(['b']);
  });
});
