import type { Quest } from '../../quests';
import type { Person } from '../../people';
import type { Place } from '../../places/models/place';
import type { Note } from '../../notes/models/note';

export type FlowItem =
  | QuestFlowItem
  | PersonFlowItem
  | PlaceFlowItem
  | NoteFlowItem;

interface BaseFlowItem {
  id: string;
  order: number;
}

export interface QuestFlowItem extends BaseFlowItem {
  type: 'quest';
  questId: string;
}

export interface PersonFlowItem extends BaseFlowItem {
  type: 'person';
  personId: string;
}

export interface PlaceFlowItem extends BaseFlowItem {
  type: 'place';
  placeId: string;
}

export interface NoteFlowItem extends BaseFlowItem {
  type: 'note';
  noteId: string;
}

/** With the resolved entity; null if it was deleted or is hidden from the viewer. */
interface Enriched<T> {
  entity: T | null;
  /** The entities of this type have not loaded yet, so a null entity says nothing. */
  pending?: boolean;
}

export type EnrichedQuestFlowItem = QuestFlowItem & Enriched<Quest>;
export type EnrichedPersonFlowItem = PersonFlowItem & Enriched<Person>;
export type EnrichedPlaceFlowItem = PlaceFlowItem & Enriched<Place>;
export type EnrichedNoteFlowItem = NoteFlowItem & Enriched<Note>;

export type EnrichedFlowItem =
  | EnrichedQuestFlowItem
  | EnrichedPersonFlowItem
  | EnrichedPlaceFlowItem
  | EnrichedNoteFlowItem;
