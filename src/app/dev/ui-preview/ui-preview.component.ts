import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';

import { applyTextSize, cachedTextSize } from '../../core/text-size';
import { AuthService } from '../../core/services/auth.service';
import { NavigationService } from '../../core/services/navigation.service';
import { renderMarkdown } from '../../shared/markdown/markdown-renderer';
import { AccessStateService } from '../../shared/services/access-state.service';
import { EntityImagesService } from '../../shared/services/entity-images.service';
import { UiAccessComponent } from '../../shared/ui/access/access.component';
import { UiAccessPopoverComponent } from '../../shared/ui/access-popover/access-popover.component';
import { UiEnergyStripComponent } from '../../shared/ui/energy-strip/energy-strip.component';
import { UiImagePickerComponent } from '../../shared/ui/image-picker/image-picker.component';
import { UiInfoAddComponent } from '../../shared/ui/info-add/info-add.component';
import { UiInfoWidgetComponent } from '../../shared/ui/info-widget/info-widget.component';
import { UiValuesComponent } from '../../shared/ui/values/values.component';
import { UiRollModifierComponent } from '../../shared/ui/roll-modifier/roll-modifier.component';
import { UiLastRollComponent } from '../../shared/ui/last-roll/last-roll.component';
import { CheckRollService } from '../../shared/services/check-roll.service';
import { PinnedRulesService } from '../../shared/services/pinned-rules.service';
import { DiceRollerService } from '../../dice/services/dice-roller.service';
import type { Person } from '../../people/models/person';
import { DataService } from '../../core/services/data.service';
import { GalleryService } from '../../core/services/gallery.service';
import { ImageService } from '../../core/services/image.service';
import { InfoType } from '../../core/enums/info-type.enum';
import type { Attribute } from '../../shared/models/attribute';
import type { EnergyChange } from '../../shared/ui/energy-strip/energy-strip.component';
import { EnemyService } from '../../enemies/services/enemy.service';
import { NotesService } from '../../notes/services/notes.service';
import { PeopleService } from '../../people/services/people.service';
import { PlaceService } from '../../places/services/place.service';
import { QuestsService } from '../../quests/services/quests.service';
import { UiEntityViewComponent } from '../../shared/ui/entity-view/entity-view.component';
import { UiAvatarComponent } from '../../shared/ui/avatar/avatar.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { UiImageGridComponent } from '../../shared/ui/image-grid/image-grid.component';
import { UiImageWidgetComponent } from '../../shared/ui/image-widget/image-widget.component';
import { UiPageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { TagTargetService } from '../../core/services/tag-target.service';
import { UiFilterChipsComponent } from '../../shared/ui/filter-chips/filter-chips.component';
import { UiTokenFieldComponent } from '../../shared/ui/token-field/token-field.component';
import { UiTimelineComponent } from '../../shared/ui/timeline/timeline.component';
import { UiTreeComponent } from '../../shared/ui/tree/tree.component';
import type { GalleryImage } from '../../core/models/gallery-image';
import { PanelService } from '../../core/services/panel.service';
import {
  SAMPLE_ACCESS, SAMPLE_BANNER, SAMPLE_ENERGIES, SAMPLE_IMAGES, SAMPLE_INFOS, SAMPLE_PLACES, SAMPLE_PORTRAIT, SAMPLE_PROVIDER_VALUES, SAMPLE_QUESTS,
  SAMPLE_TIMELINE, SAMPLE_DICE, SAMPLE_PERSON, SamplePins,
} from './ui-preview.samples';

const SPOTIFY_ID = '4cOdK2wGLETKBW3PvgPWqT';

/**
 * Dev-only page (/dev/ui) showing every te-* control, type style and ui-*
 * component, to compare with docs/design/components/<Name>/preview.html.
 */
@Component({
  selector: 'app-ui-preview',
  imports: [
    UiAccessComponent, UiAvatarComponent, UiFilterChipsComponent, UiImageGridComponent, UiImageWidgetComponent, UiPageHeaderComponent,
    UiTimelineComponent, UiTreeComponent, UiAccessPopoverComponent, UiEnergyStripComponent, UiImagePickerComponent,
    UiInfoAddComponent, UiInfoWidgetComponent, UiValuesComponent, UiRollModifierComponent, UiLastRollComponent,
    UiEntityViewComponent, IconComponent, ReactiveFormsModule, UiTokenFieldComponent,
  ],
  providers: [
    { provide: AccessStateService, useValue: SAMPLE_PROVIDER_VALUES.accessState },
    { provide: EntityImagesService, useValue: SAMPLE_PROVIDER_VALUES.entityImages },
    { provide: PanelService, useValue: SAMPLE_PROVIDER_VALUES.panel },
    { provide: TagTargetService, useValue: SAMPLE_PROVIDER_VALUES.tagTargets },
    { provide: AuthService, useValue: SAMPLE_PROVIDER_VALUES.auth },
    { provide: DataService, useValue: SAMPLE_PROVIDER_VALUES.data },
    { provide: GalleryService, useValue: SAMPLE_PROVIDER_VALUES.gallery },
    { provide: ImageService, useValue: SAMPLE_PROVIDER_VALUES.images },
    { provide: PeopleService, useValue: SAMPLE_PROVIDER_VALUES.people },
    { provide: PlaceService, useValue: SAMPLE_PROVIDER_VALUES.places },
    { provide: QuestsService, useValue: SAMPLE_PROVIDER_VALUES.quests },
    { provide: NotesService, useValue: SAMPLE_PROVIDER_VALUES.notes },
    { provide: EnemyService, useValue: SAMPLE_PROVIDER_VALUES.enemies },
    // The real roll service, its own instance here, rolling without storing.
    { provide: DiceRollerService, useValue: SAMPLE_DICE },
    CheckRollService,
    { provide: PinnedRulesService, useFactory: () => new SamplePins() },
  ],
  templateUrl: './ui-preview.component.html',
  styleUrl: './ui-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiPreviewComponent implements AfterViewInit, OnDestroy {
  private readonly partial = viewChild.required<ElementRef<HTMLInputElement>>('partial');
  private readonly sanitizer = inject(DomSanitizer);

  constructor() {
    // /dev/ui has no entry in the page labels; without this the title line
    // keeps the previous page's.
    inject(NavigationService).setPageLabel('Bausteine');
  }

  protected readonly images = SAMPLE_IMAGES;
  protected readonly entityInfos = new Map([[InfoType.Appearance, SAMPLE_INFOS.slice(0, 2)]]);
  protected readonly places = SAMPLE_PLACES;
  protected readonly quests = SAMPLE_QUESTS;
  protected readonly timeline = SAMPLE_TIMELINE;
  protected readonly access = SAMPLE_ACCESS;
  protected readonly portrait = SAMPLE_PORTRAIT;
  protected readonly banner = SAMPLE_BANNER;

  protected readonly infos = SAMPLE_INFOS;
  protected readonly infoTypes = InfoType;
  protected readonly canEditInfo = () => true;
  protected readonly categories = [
    { type: InfoType.Background, label: 'Hintergrund' },
    { type: InfoType.Goals, label: 'Ziele' },
  ];
  protected readonly energies = signal<Attribute[]>(SAMPLE_ENERGIES);
  protected readonly popoverOpen = signal(true);
  protected readonly person = SAMPLE_PERSON as unknown as Person;
  protected readonly picked = signal<string | null>(null);

  protected readonly textSize = signal<16 | 18>(cachedTextSize() ?? 18);
  protected readonly chips = [{ key: 'a', label: 'Artefakte', count: 6 }, { key: 'z', label: 'Zitat', count: 3 }];
  protected readonly chip = signal<string | null>(null);
  protected readonly traits = new FormControl('Form, Heilung');
  protected readonly traitsInUse = [
    { value: 'Eigenschaft', count: 7 }, { value: 'Einfluss', count: 6 }, { value: 'Eigenschaften', count: 1 },
  ];
  protected readonly treeFilter = signal('');
  protected readonly selecting = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set(['3']));
  protected readonly roleOf = (image: GalleryImage) => image.kind === 'portrait' ? 'Porträt' : null;

  // The renderer's own output, so the chips look as in any text.
  protected readonly spotifyChips = this.sanitizer.bypassSecurityTrustHtml(renderMarkdown(
    `[Sturm über Nequaria – Hans Zimmer](https://open.spotify.com/track/${SPOTIFY_ID}) `
    + `[Seefahrt](https://open.spotify.com/album/${SPOTIFY_ID}) `
    + `[Abend am Hafen – Gordon](https://open.spotify.com/playlist/${SPOTIFY_ID})`,
    undefined, { spotify: true },
  ));
  protected readonly spotifyLabels = this.sanitizer.bypassSecurityTrustHtml(renderMarkdown(
    `[Sturm über Nequaria – Hans Zimmer](https://open.spotify.com/track/${SPOTIFY_ID})`,
  ));

  ngAfterViewInit(): void {
    this.partial().nativeElement.indeterminate = true;
  }

  ngOnDestroy(): void {
    applyTextSize(cachedTextSize());
  }

  /** The user's text size (16 or 18 px), for checking both. */
  setTextSize(size: 16 | 18): void {
    this.textSize.set(size);
    applyTextSize(size);
  }

  /** The sample keeps what a page would save. */
  changeEnergy(change: EnergyChange): void {
    this.energies.update(all => all.map(a => a.type === change.type ? { ...a, ...change } : a));
  }

  removeEnergy(type: string): void {
    this.energies.update(all => all.filter(a => a.type !== type));
  }

  addEnergy(type: string): void {
    this.energies.update(all => [...all, { type, current: 10, max: 10 }]);
  }

  toggleSelected(image: GalleryImage): void {
    const next = new Set(this.selected());
    if (next.has(image.id)) {
      next.delete(image.id);
    } else {
      next.add(image.id);
    }
    this.selected.set(next);
  }
}
