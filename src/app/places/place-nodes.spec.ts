import { placeNodes } from './place-nodes';

describe('placeNodes', () => {
  const place = (id: string, name: string, type: string, parent?: string) =>
    ({ id, name, type, ...(parent && { parent: { id: parent } }) }) as any;

  it('nests the places and counts what each holds directly', () => {
    const [myranor] = placeNodes([
      place('m', 'Myranor', 'landmass'), place('s', 'Meer der schwimmenden Inseln', 'ocean', 'm'),
      place('n', 'Nequaria', 'city', 's'), place('h', 'Hafen', 'place', 'n'), place('t', 'Teres', 'island', 's'),
    ], false);
    expect([myranor.type, myranor.meta, myranor.link]).toEqual(['Landmasse', '1 Ort', '/places/m']);
    const [sea] = myranor.children;
    expect(sea.meta).toBe('2 Orte');
    expect(sea.children[0].children[0].name).toBe('Hafen');
    expect(sea.children[1].meta).toBeUndefined();
  });

  it('marks drafts', () => {
    expect(placeNodes([{ ...place('a', 'A', 'city'), status: 'draft' }], true)[0].draft).toBeTrue();
  });

  it('shows who can see a place to GMs only, and not on drafts', () => {
    const gareth = place('a', 'A', 'city');
    expect(placeNodes([gareth], true)[0].access).toBe(gareth);
    expect(placeNodes([gareth], false)[0].access).toBeUndefined();
    expect(placeNodes([{ ...gareth, status: 'draft' }], true)[0].access).toBeUndefined();
  });
});
