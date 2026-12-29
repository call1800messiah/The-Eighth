import { TreeNode, ancestorsOf, branchIds, buildTree, filterTree, findNode, sortTree } from './tree-node';

const node = (name: string, children: TreeNode[] = []): TreeNode =>
  ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, link: `/places/${name}`, children });

describe('sortTree', () => {
  it('orders every level alphabetically, umlauts in place', () => {
    const sorted = sortTree([node('Bremen'), node('Ägypten', [node('Theben'), node('Abydos')]), node('Aachen')]);
    expect(sorted.map(n => n.name)).toEqual(['Aachen', 'Ägypten', 'Bremen']);
    expect(sorted[1].children.map(n => n.name)).toEqual(['Abydos', 'Theben']);
  });
});

describe('filterTree', () => {
  const tree = [
    node('Myranor', [node('Küste', [node('Hafen von Nequaria'), node('Leuchtturm')]), node('Wüste')]),
    node('Aventurien'),
  ];

  it('keeps a deep hit with its path and drops what does not match', () => {
    const hits = filterTree(tree, 'hafen');
    expect(hits.map(n => n.name)).toEqual(['Myranor']);
    expect(hits[0].children.map(n => n.name)).toEqual(['Küste']);
    expect(hits[0].children[0].children.map(n => n.name)).toEqual(['Hafen von Nequaria']);
  });

  it('ignores case and accents', () => {
    expect(filterTree(tree, 'KUSTE')[0].children.map(n => n.name)).toEqual(['Küste']);
  });

  it('keeps everything under a hit', () => {
    expect(filterTree(tree, 'küste')[0].children[0].children.length).toBe(2);
  });

  it('returns the tree unchanged for an empty filter', () => {
    expect(filterTree(tree, '  ')).toBe(tree);
  });
});

describe('filterTree with the query language', () => {
  const tree = [
    { ...node('Gareth', [node('Hafen'), node('Palast')]), search: ['Stadt'] },
    { ...node('Punin'), search: ['Stadt der Magier'] },
  ];

  it('looks at the further text, too', () => {
    expect(filterTree(tree, 'magier').map(n => n.name)).toEqual(['Punin']);
  });

  it('knows alternatives and exclusions', () => {
    expect(filterTree(tree, 'gareth | punin').length).toBe(2);
    expect(filterTree(tree, 'stadt -magier').map(n => n.name)).toEqual(['Gareth']);
  });

  it('drops what is excluded beneath a hit', () => {
    const [gareth] = filterTree(tree, '-palast');
    expect(gareth.children.map(n => n.name)).toEqual(['Hafen']);
  });
});

describe('trees from places and quests', () => {
  interface Item { id: string; parent?: { id: string } }
  const item = (id: string, parent?: string): Item => ({ id, ...(parent && { parent: { id: parent } }) });
  const build = (items: Item[]) => buildTree(items, (i, children) => ({ id: i.id, name: i.id, link: '', children }));
  const deep = Array.from({ length: 12 }, (_, i) => item(`n${i}`, i ? `n${i - 1}` : undefined));

  it('nests to any depth, whatever the order', () => {
    const found = findNode(build([...deep].reverse()), 'n11');
    expect(found?.id).toBe('n11');
    expect(build(deep).length).toBe(1);
    expect(ancestorsOf(deep, deep[11]).map(i => i.id)).toEqual(deep.slice(0, 11).map(i => i.id));
  });

  it('puts an item whose parent is hidden at the top', () => {
    expect(build([item('a', 'hidden'), item('b', 'a')]).map(n => n.id)).toEqual(['a']);
    expect(ancestorsOf([item('a', 'hidden')], item('a', 'hidden'))).toEqual([]);
  });

  it('shows items that are each other\'s parent, once, and ends', () => {
    const circle = [item('a', 'b'), item('b', 'a')];
    const nodes = build(circle);
    expect(nodes.map(n => n.id)).toEqual(['a']);
    expect(nodes[0].children.map(n => n.id)).toEqual(['b']);
    expect(ancestorsOf(circle, circle[0]).map(i => i.id)).toEqual(['b']);
  });

  it('collects an item with everything beneath it', () => {
    expect([...branchIds([item('c', 'b'), item('b', 'a'), item('a'), item('x')], 'a')].sort()).toEqual(['a', 'b', 'c']);
  });
});
