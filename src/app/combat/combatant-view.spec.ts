import { canPlay, combatantName, healthOf, isYours, kindLabel, nextOwnTurn, seesEnergies, statsOf, turnHint } from './combatant-view';

describe('combatant view', () => {
  const gm = { id: 'gm', isGM: true } as any;
  const player = { id: 'p', isGM: false } as any;
  const pc = (owner: string, extra: any = {}) => ({ id: 'pc', active: true, person: { id: 'x', name: 'Tau Ben', pc: true, owner }, attributes: [], ...extra }) as any;
  const enemy = (extra: any = {}) => ({ id: 'e', active: true, name: 'Ork 1', enemyId: 'lib', stats: { at: 12 }, attributes: [{ type: 'lep', current: 7, max: 30 }], ...extra }) as any;

  it('shows players the energies of player characters only', () => {
    expect(seesEnergies(player, pc('other'))).toBeTrue();
    expect(seesEnergies(player, enemy())).toBeFalse();
    expect(seesEnergies(gm, enemy())).toBeTrue();
  });

  it('gives the stat block to the GM and the owner', () => {
    expect(statsOf(player, enemy())).toBeNull();
    expect(statsOf(gm, enemy())).toEqual({ at: 12 });
    expect(statsOf(player, pc('p', { person: { owner: 'p', combatStats: { gs: 8 } } }))).toEqual({ gs: 8 });
    expect(canPlay(player, pc('other'))).toBeFalse();
    expect(canPlay(null, pc('other'))).toBeFalse();
  });

  it('names people as the viewer may see them', () => {
    expect(combatantName(gm, pc('other'))).toBe('Tau Ben');
    expect(combatantName(player, pc('other'))).toBe('Tau');
    expect(combatantName(player, enemy())).toBe('Ork 1');
    expect(kindLabel(player, pc('p'))).toBe('Du');
    expect(kindLabel(gm, enemy())).toBe('Gegner');
  });

  it('calls only your own player character "Du": an NPC is "NSC" for its GM, others show their player', () => {
    const npc = { id: 'n', active: true, person: { id: 'y', name: 'Mholur', pc: false, owner: 'gm' }, attributes: [] } as any;
    const users = [{ id: 'p', name: 'Papstschlumpf' }, { id: 'other', name: 'Messiah' }] as any[];
    expect(kindLabel(gm, npc, users)).toBe('NSC');
    expect(isYours(gm, npc)).toBeFalse();
    expect(canPlay(gm, npc)).toBeTrue();
    expect(kindLabel(player, pc('p'), users)).toBe('Du');
    expect(kindLabel(player, pc('other'), users)).toBe('Messiah');
    expect(kindLabel(gm, pc('p'), users)).toBe('Papstschlumpf');
    // Until the users are read.
    expect(kindLabel(gm, pc('p'))).toBe('Spielercharakter');
    // The GM's NPCs never count as the GM's next turn.
    expect(nextOwnTurn(gm, [npc], null)).toBeNull();
  });

  it('describes the health of others, and whoever is out as kampfunfähig', () => {
    expect(healthOf(enemy(), [75, 50, 25])?.label).toContain('kritisch');
    expect(healthOf(enemy({ active: false }), [75, 50, 25])?.state).toBe('down');
    expect(healthOf(enemy({ attributes: [] }), [75, 50, 25])).toBeNull();
  });

  it('counts the turns until the viewer acts', () => {
    const list = [enemy({ id: 'now' }), enemy({ id: 'done', hasActed: true }), enemy({ id: 'e2' }), pc('p')];
    const next = nextOwnTurn(player, list, 'now');
    expect(next?.turns).toBe(2);
    expect(turnHint(next)).toContain('in zwei Zügen dran');
    expect(turnHint({ name: 'Tau', turns: 1 })).toBe('Tau ist als Nächstes dran');
    expect(nextOwnTurn(player, [pc('p', { hasActed: true })], null)).toBeNull();
    expect(turnHint(null)).toBe('');
  });
});
