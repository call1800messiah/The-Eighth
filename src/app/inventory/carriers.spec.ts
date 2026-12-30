import { carrierBlocks } from './carriers';

describe('carrierBlocks', () => {
  const item = (name: string, character: string, amount = 1) => ({ id: name, name, character, amount, owner: 'u' });

  it('joins carriers that differ only in spaces, the fullest first, items alphabetical', () => {
    const blocks = carrierBlocks([item('Seil', 'Thalio '), item('Äxte', 'Thalio', 3), item('Zelt', 'Schiff')]);
    expect(blocks.map(block => [block.name, block.pieces, block.items.map(own => own.name)])).toEqual([
      ['Thalio', 4, ['Äxte', 'Seil']],
      ['Schiff', 1, ['Zelt']],
    ]);
  });

  it('keeps items without a carrier', () => {
    expect(carrierBlocks([item('Seil', ''), item('Zelt', 'Schiff')]).map(block => block.carrier)).toEqual(['', 'Schiff']);
    expect(carrierBlocks([item('Seil', '')])[0].name).toBe('Ohne Träger');
    expect(carrierBlocks([item('Seil', null as any)])[0].name).toBe('Ohne Träger');
  });
});
