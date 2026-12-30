import { EditedItems } from './edited-items';

describe('EditedItems', () => {
  const a = { id: 'a', text: 'alt' };
  const b = { id: 'b', text: 'b' };

  it('shows an edited item as it was, also after it changed or went elsewhere', () => {
    const edited = new EditedItems<typeof a>();
    edited.start(a);
    expect(edited.hold([{ id: 'a', text: 'neu' }, b])).toEqual([a, b]);
    expect(edited.hold([b])).toEqual([b, a]);
  });

  it('goes back to the live items when the edit ends', () => {
    const edited = new EditedItems<typeof a>();
    edited.start(a);
    edited.stop('a');
    expect(edited.has('a')).toBeFalse();
    expect(edited.hold([b])).toEqual([b]);
  });
});
