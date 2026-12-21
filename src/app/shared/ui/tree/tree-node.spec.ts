import { TreeNode, filterTree, sortTree } from './tree-node';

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
