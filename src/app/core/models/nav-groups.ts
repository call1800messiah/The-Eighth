import type { IconName } from '../../shared/icon/icons';

export interface NavLink {
  label: string;
  link: string;
  icon: IconName;
}

export interface NavGroup {
  label: string;
  entries: NavLink[];
  gmOnly?: boolean;
}

const GROUPS: NavGroup[] = [
  {
    label: 'Spieltisch',
    entries: [
      { label: 'Übersicht', link: '/overview', icon: 'layout-dashboard' },
      { label: 'Sessions', link: '/flow', icon: 'scroll-text' },
      { label: 'Kampf', link: '/combat', icon: 'swords' },
    ],
  },
  {
    label: 'Welt',
    entries: [
      { label: 'Personen', link: '/people', icon: 'users' },
      { label: 'Orte', link: '/places', icon: 'map-pin' },
      { label: 'Gegner', link: '/enemies', icon: 'crosshair' },
      { label: 'Abenteuer', link: '/quests', icon: 'compass' },
      { label: 'Galerie', link: '/gallery', icon: 'images' },
      { label: 'Projekte', link: '/projects', icon: 'hammer' },
    ],
  },
  {
    label: 'Werkzeuge',
    entries: [
      { label: 'Notizen', link: '/notes', icon: 'notebook-pen' },
      { label: 'Inventar', link: '/inventory', icon: 'backpack' },
      { label: 'Regeln', link: '/rules', icon: 'book-open' },
      { label: 'Achievements', link: '/achievements', icon: 'trophy' },
    ],
  },
  {
    label: 'Spielleitung',
    gmOnly: true,
    entries: [
      { label: 'Entwürfe', link: '/drafts', icon: 'file-pen' },
    ],
  },
];

/** The nav rail's groups (docs/design/README.md, "Nav rail"). */
export function navGroups(isGM: boolean): NavGroup[] {
  return GROUPS.filter(group => isGM || !group.gmOnly);
}

/** The phone tab bar's links; Held and Mehr are shell buttons. */
export const PHONE_TABS: NavLink[] = ['/overview', '/combat', '/people']
  .map(link => GROUPS.flatMap(group => group.entries).find(entry => entry.link === link)!);
