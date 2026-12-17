import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { PopoverChild } from '../../models/popover-child';
import type { ImageEntityType, ImageRecord, ImageRole, ImageUsage } from '../../../core/models/image';
import { ImageService } from '../../../core/services/image.service';
import { MentionService } from '../../../core/services/mention.service';

export interface DeleteImageProps {
  image: ImageRecord;
}

/** The noun for a display role ("Porträt von Katun"); `depicts` reads "Markiert bei Katun". */
const ROLE_NOUNS: Record<Exclude<ImageRole, 'depicts'>, string> = {
  portrait: 'Porträt',
  banner: 'Banner',
  cover: 'Titelbild',
  icon: 'Symbol',
  map: 'Karte',
};

/** An entity the viewer cannot name (hidden, or a type without names), after a noun: "Symbol eines Erfolgs". */
const UNNAMED_GENITIVE: Record<ImageEntityType, string> = {
  person: 'einer Person',
  place: 'eines Orts',
  quest: 'einer Quest',
  note: 'einer Notiz',
  enemy: 'eines Gegners',
  achievement: 'eines Erfolgs',
  historic_event: 'eines Ereignisses',
};

/** The same after "bei": "Markiert bei einem Ort". */
const UNNAMED_DATIVE: Record<ImageEntityType, string> = {
  person: 'einer Person',
  place: 'einem Ort',
  quest: 'einer Quest',
  note: 'einer Notiz',
  enemy: 'einem Gegner',
  achievement: 'einem Erfolg',
  historic_event: 'einem Ereignis',
};

/**
 * Asks before deleting an image, listing where it is used. Deleting removes
 * the image everywhere: its links go with it.
 */
@Component({
  selector: 'app-delete-image',
  templateUrl: './delete-image.component.html',
  styleUrls: ['./delete-image.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class DeleteImageComponent implements OnInit, PopoverChild {
  private cdr = inject(ChangeDetectorRef);
  private images = inject(ImageService);
  private mentions = inject(MentionService);

  @Input() props: DeleteImageProps;
  @Output() dismissPopover = new EventEmitter<boolean>();
  busy = false;
  error: string | null = null;
  /** Where the image is used, as sentences; null while loading. */
  usages: string[] | null = null;

  async ngOnInit(): Promise<void> {
    try {
      const [links, targets] = await Promise.all([
        this.images.usages(this.props.image.id),
        firstValueFrom(this.mentions.getTargets()),
      ]);
      const names = new Map(targets.map(target => [`${target.entityType}/${target.entityId}`, target.name]));
      this.usages = links.map(link => DeleteImageComponent.describe(link, names));
    } catch (error) {
      console.error('Loading image usages failed', error);
      this.usages = [];
      this.error = 'Wo das Bild verwendet wird, ließ sich nicht laden.';
    }
    this.cdr.markForCheck();
  }


  async delete(): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      await this.images.delete(this.props.image.id);
      this.dismissPopover.emit(true);
    } catch (error) {
      console.error('Deleting image failed', error);
      this.error = 'Das Bild konnte nicht gelöscht werden.';
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
    }
  }


  private static describe(link: ImageUsage, names: Map<string, string>): string {
    if (link.entityType === 'combat_session') {
      return 'Karte eines Kampfes';
    }
    const name = names.get(`${link.entityType}/${link.entityId}`);
    if (link.role === 'depicts') {
      return `Markiert bei ${name ?? UNNAMED_DATIVE[link.entityType]}`;
    }
    const noun = ROLE_NOUNS[link.role];
    return name ? `${noun} von ${name}` : `${noun} ${UNNAMED_GENITIVE[link.entityType]}`;
  }
}
