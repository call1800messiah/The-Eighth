import { BehaviorSubject, of } from 'rxjs';

import { DiceRollerService } from '../../dice/services/dice-roller.service';

import type { GalleryImage } from '../../core/models/gallery-image';
import type { TreeNode } from '../../shared/ui/tree/tree-node';
import type { TimelineEntry } from '../../shared/ui/timeline/timeline.component';
import type { AccessState } from '../../shared/services/access-state.service';
import type { AccessControlledItem } from '../../core/models/access-controlled-item';
import { InfoType } from '../../core/enums/info-type.enum';
import type { Info } from '../../shared/models/info';
import type { Attribute } from '../../shared/models/attribute';

// Sample data for /dev/ui only. Placeholder images are plain gradients.

/** A PNG gradient; Angular's URL sanitizer blocks SVG data URLs in src and style bindings. */
function placeholder(from: string, to: string, width: number, height: number): string {
  const scale = 200 / Math.max(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) {
    return '';
  }
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

const image = (id: string, width: number, height: number, colours: [string, string], extra: Partial<GalleryImage> = {}): GalleryImage => {
  const url = placeholder(colours[0], colours[1], width, height);
  return {
    id, storagePath: '', width, height, kind: 'scene', caption: '', altText: `Beispielbild ${id}`, credit: '', date: null,
    owner: 'u1', createdAt: new Date(), shared: true, links: [], url, thumbUrl: url, largeUrl: url, ...extra,
  };
};

export const SAMPLE_IMAGES: GalleryImage[] = [
  image('1', 1600, 900, ['#2c5866', '#0b1a22']),
  image('2', 900, 1200, ['#5a3a2c', '#1a0f0b'], { kind: 'portrait', shared: false }),
  image('3', 1200, 1200, ['#3f5a2c', '#121a0b']),
  image('4', 1800, 800, ['#2c3f66', '#0b1122'], { caption: 'Der **Hafen** von Nequaria' }),
  image('5', 800, 1000, ['#663f2c', '#220f0b'], { kind: 'portrait' }),
  image('6', 1400, 1000, ['#4a2c66', '#140b22']),
];

export const SAMPLE_PORTRAIT = placeholder('#3a6b63', '#0b1a18', 300, 400);
export const SAMPLE_BANNER = placeholder('#2c5866', '#04070c', 1600, 500);

const place = (id: string, name: string, type: string, children: TreeNode[] = [], extra: Partial<TreeNode> = {}): TreeNode =>
  ({ id, name, type, link: `/places/${id}`, children, icon: 'map-pin', ...extra });

export const SAMPLE_PLACES: TreeNode[] = [
  place('myr', 'Myranor', 'Kontinent', [
    place('kue', 'Küste der Mittnacht', 'Region', [
      place('neq', 'Nequaria', 'Stadt', [place('haf', 'Hafen von Nequaria', 'Viertel')], { thumbUrl: SAMPLE_IMAGES[0].thumbUrl, meta: '1 Ort' }),
      place('leu', 'Leuchtturm', 'Bauwerk'),
    ], { meta: '2 Orte' }),
    place('wue', 'Ödland', 'Region'),
  ], { meta: '2 Orte' }),
  place('ave', 'Aventurien', 'Kontinent'),
];

const quest = (id: string, name: string, children: TreeNode[] = [], extra: Partial<TreeNode> = {}): TreeNode =>
  ({ id, name, type: 'Nebenquest', link: `/quests/${id}`, children, ...extra });

export const SAMPLE_QUESTS: TreeNode[] = [
  quest('arm', 'Armada der Meere', [
    quest('flo', 'Die Flotte sammeln', [], { done: true }),
    quest('wer', 'Werft in Nequaria', [quest('hol', 'Holz aus dem Ödland')], { progress: { done: 0, total: 1 }, meta: '0 von 1' }),
    quest('kap', 'Einen Kapitän finden', [], { done: true }),
  ], { type: 'Hauptquest', progress: { done: 2, total: 3 }, meta: '2 von 3' }),
  quest('ber', 'Bernsteinhandel'),
];

export const SAMPLE_TIMELINE: TimelineEntry[] = [
  { id: '3', date: '3. Peraine 1036 BF', text: 'Die **Flotte** sticht von Nequaria aus in See.' },
  { id: '2', date: 'Ingerimm 1036 BF', text: 'Die Werft nimmt den ersten Auftrag an.' },
  { id: '1', date: '1035 BF', text: 'Ankunft an der Küste der Mittnacht.' },
];

/** One item per access state, told apart by id. */
export const SAMPLE_ACCESS: Record<'none' | 'some' | 'all', AccessControlledItem> = {
  none: { id: 'none', collection: 'notes', owner: 'gm', access: [] },
  some: { id: 'some', collection: 'notes', owner: 'gm', access: [] },
  all: { id: 'all', collection: 'notes', owner: 'gm', access: [] },
};

const ACCESS_STATES: Record<string, AccessState> = {
  none: { state: 'none', names: ['Spielleitung'], sharedWith: [], ownerName: 'Spielleitung' },
  some: { state: 'some', names: ['Ana', 'Ben', 'Spielleitung'], sharedWith: ['Ana', 'Ben'], ownerName: 'Spielleitung' },
  all: { state: 'all', names: [], sharedWith: ['Ana', 'Ben', 'Cleo'], ownerName: 'Spielleitung' },
};

/** Stand-ins for the services of the self-loading components. */
const member = (id: string, name: string, seen: number) =>
  ({ user: { id, name, isGM: false, viewBanner: true, viewName: true, viewTitle: true }, seen, total: 3 });

export const SAMPLE_MEMBERS = [member('ana', 'Ana', 3), member('ben', 'Ben', 1), member('cleo', 'Cleo', 0)];

const info = (id: string, type: InfoType, content: string): Info => ({
  id, type, content, collection: 'people', owner: 'gm', access: [], created: new Date(), modified: new Date(),
});

export const SAMPLE_INFOS: Info[] = [
  info('some', InfoType.Appearance, 'Groß, wettergegerbt, eine **Narbe** quer über dem Kinn.'),
  info('none', InfoType.Appearance, 'Trägt immer den Siegelring der Familie.'),
  info('all', InfoType.Character, 'Ruhig, bis jemand die Mannschaft beleidigt.'),
];

export const SAMPLE_ENERGIES: Attribute[] = [
  { type: 'lep', current: 24, max: 32 },
  { type: 'aup', current: 38, max: 32 },
  { type: 'asp', current: -4, max: 20 },
];

const SAMPLE_PLACE = { id: 'some', name: 'Hafen von Khunchom', type: 'place', parent: { id: 'kh', name: 'Khunchom' }, inhabitants: 'etwa 2.000', owner: 'gm' };
const SAMPLE_NOTE = {
  id: 'note', title: 'Gerücht', category: 'Idee', owner: 'gm',
  content: 'Im Hafen liegt seit **drei Tagen** ein Schiff ohne Mannschaft.',
};

export const SAMPLE_PROVIDER_VALUES = {
  people: { getPeople: () => of([]) },
  places: { getPlaces: () => of([SAMPLE_PLACE]) },
  quests: { getQuests: () => of([]) },
  notes: { getNotes: () => of([SAMPLE_NOTE]), store: () => Promise.resolve({ success: true }) },
  enemies: { schema$: of(null), getEnemyById: () => of(null) },
  accessState: {
    watch: (item: AccessControlledItem) => of(ACCESS_STATES[item.id] ?? ACCESS_STATES['none']),
    watchMany: () => of(SAMPLE_MEMBERS),
    changeMany: () => Promise.resolve(true),
    edit: () => undefined,
  },
  data: {
    storeInfo: () => Promise.resolve({ success: true, id: 'sample' }),
    deleteInfo: () => Promise.resolve(true),
  },
  gallery: {
    search: (filter: { tags: unknown[] }) => Promise.resolve(filter.tags.length ? SAMPLE_IMAGES.slice(1, 2) : SAMPLE_IMAGES),
  },
  images: { setDisplayImage: () => Promise.resolve() },
  entityImages: {
    watchAll: (_type: string, id: string) => of({ images: id === 'empty' ? [] : SAMPLE_IMAGES, failed: false }),
    galleryParams: () => ({}),
    add: () => undefined,
  },
  /** The image picker's upload opens no form on the sample page. */
  panel: { openForm: () => false },
  tagTargets: { getTargets: () => of([]), getTargetMap: () => of(new Map()) },
  auth: { user$: of({ id: 'gm', name: 'Spielleitung', isGM: true }) },
};

/** A character like the board's Katun, for ui-values. */
export const SAMPLE_PERSON = {
  id: 'sample-katun',
  name: 'Katun',
  attributes: [
    ['mu', 12], ['kl', 15], ['in', 15], ['ch', 13], ['ff', 15], ['ge', 13], ['ko', 12], ['kk', 14], ['mr', 6], ['gs', 8],
    ['lep', 16],
  ].map(([type, value]) => ({ type, current: value, max: value })),
  advantages: [
    { id: 'a1', name: 'Begabung für Talent', details: 'Mechanik' },
    { id: 'a2', name: 'Gebildet', level: '5' },
  ],
  disadvantages: [{ id: 'd1', name: 'Höhenangst', level: '4' }],
  feats: [
    { id: 'f1', name: 'Ausweichen', level: '2', category: 'Kampf' },
    { id: 'f2', name: 'Kulturkunde', details: 'Nequarianer', category: 'Allgemein' },
    { id: 'f3', name: 'Regeneration', level: '2', category: 'Magisch und karmal' },
  ],
  skills: [
    { id: 's1', name: 'Mechanik', value: 23, attributeOne: 'kl', attributeTwo: 'kl', attributeThree: 'ff', category: 'Wissenstalente' },
    { id: 's2', name: 'Sternkunde', value: 1, attributeOne: 'kl', attributeTwo: 'kl', attributeThree: 'in', category: 'Wissenstalente' },
    { id: 's3', name: 'Körperbeherrschung', value: 12, attributeOne: 'mu', attributeTwo: 'in', attributeThree: 'ge', category: 'Körperliche Talente' },
    { id: 's4', name: 'Etikette', value: 0, attributeOne: 'kl', attributeTwo: 'in', attributeThree: 'ch', category: 'Gesellschaftliche Talente' },
    { id: 's5', name: 'Dolche', value: 2, encumbrance: 'BE-1', category: 'Kampftechniken' },
    { id: 's6', name: 'Speere', value: 17, encumbrance: 'BE-3', category: 'Kampftechniken' },
  ],
  spells: [{ id: 'z1', name: 'Balsam Salabunde', value: 7, attributeOne: 'kl', attributeTwo: 'in', attributeThree: 'ch', category: 'Heilung' }],
  liturgys: [],
  cantrips: [],
} as const;

const d20 = () => Math.ceil(Math.random() * 20);

/**
 * Rolls like DiceRollerService (edition 4 rules, +N easier), without storing
 * anything; Meisterlich and Patzer as there.
 */
export const SAMPLE_DICE = {
  edition: 4,
  attributeCheck: (attribute: number, modifier: number) => {
    const die = d20();
    const result = attribute - (die - modifier);
    const special = die === 1 ? 1 : die === 20 ? -1 : 0;
    return { dice: [die], result, special, success: special === 1 || (special === 0 && result >= 0), saved: Promise.resolve(true) };
  },
  skillCheck: (first: number, second: number, third: number, skill: number, modifier: number) => {
    const dice: [number, number, number] = [d20(), d20(), d20()];
    // The real edition 4 validation (stored sign: positive is harder), so the
    // preview rolls exactly as the app does, negative talent values included.
    const result = DiceRollerService.validateSkillCheck(
      { attributes: [first, second, third], rolls: dice, skillPoints: skill, modifier: -modifier });
    const special = DiceRollerService.specialResult(dice);
    return { dice, result, special, success: special === 1 || (special === 0 && result > 0), saved: Promise.resolve(true) };
  },
};

/** Pins kept in memory for the page's lifetime. */
export class SamplePins {
  private readonly pins = new BehaviorSubject<ReadonlySet<string>>(new Set(['s1']));
  watch = () => this.pins.asObservable();
  toggle = (_person: string, rule: string, pinned: boolean) => {
    const next = new Set(this.pins.value);
    if (pinned) {
      next.add(rule);
    } else {
      next.delete(rule);
    }
    this.pins.next(next);
    return Promise.resolve(true);
  };
}
