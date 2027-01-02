import { navGroups, PHONE_TABS } from './nav-groups';

describe('navGroups', () => {
  const labels = (isGM: boolean) => navGroups(isGM).map(group => group.label);
  const entries = (isGM: boolean, group: string) =>
    navGroups(isGM).find(g => g.label === group)!.entries.map(entry => `${entry.label} ${entry.link}`);

  it('gives players the three shared groups', () => {
    expect(labels(false)).toEqual(['Spieltisch', 'Welt', 'Werkzeuge']);
  });

  it('adds Spielleitung for GMs, with Gegner under Welt as for players', () => {
    expect(labels(true)).toEqual(['Spieltisch', 'Welt', 'Werkzeuge', 'Spielleitung']);
    expect(entries(true, 'Spielleitung')).toEqual(['Entwürfe /drafts']);
    expect(entries(true, 'Welt')).toEqual(entries(false, 'Welt'));
  });

  it('gives Gegner an icon of its own, not the skull that marks the dead', () => {
    const enemies = navGroups(true).flatMap(group => group.entries).find(entry => entry.link === '/enemies')!;
    expect(enemies.icon).toBe('crosshair');
  });

  it('orders each group as the design does', () => {
    expect(entries(false, 'Spieltisch')).toEqual(['Übersicht /overview', 'Sessions /flow', 'Kampf /combat']);
    expect(entries(false, 'Welt')).toEqual(['Personen /people', 'Orte /places', 'Gegner /enemies', 'Abenteuer /quests', 'Galerie /gallery', 'Projekte /projects']);
    expect(entries(false, 'Werkzeuge')).toEqual(['Notizen /notes', 'Inventar /inventory', 'Regeln /rules', 'Achievements /achievements']);
  });

  it('gives every entry an icon', () => {
    for (const group of navGroups(true)) {
      for (const entry of group.entries) {
        expect(entry.icon).withContext(entry.label).toBeTruthy();
      }
    }
  });

  it('puts Übersicht, Kampf and Personen in the phone tabs', () => {
    expect(PHONE_TABS.map(entry => entry.link)).toEqual(['/overview', '/combat', '/people']);
  });
});
