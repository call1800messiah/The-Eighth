import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { from, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators';

import { AddCombatantsComponent } from '../../../combat/components/add-combatants/add-combatants.component';
import { CombatService } from '../../../combat/services/combat.service';
import type { Combatant } from '../../../combat/models/combatant';
import { NavigationService } from '../../../core/services/navigation.service';
import { PanelService } from '../../../core/services/panel.service';
import { PopoverService } from '../../../core/services/popover.service';
import { ToastService } from '../../../core/services/toast.service';
import { RulesService } from '../../../rules/services/rules.service';
import { ImagePickerProps, UiImagePickerComponent } from '../../../shared/ui/image-picker/image-picker.component';
import { enemySections, unknownStats } from '../../enemy-sections';
import type { Enemy } from '../../models/enemy';
import { EnemyService } from '../../services/enemy.service';
import { CreateNpcComponent } from '../create-npc/create-npc.component';
import { DeleteEnemyComponent } from '../delete-enemy/delete-enemy.component';
import { EditEnemyComponent } from '../edit-enemy/edit-enemy.component';

const HEAD = 'head';

/** One enemy of the library: its image, what to do with it, and the stat block by section. */
@Component({
  selector: 'app-enemy',
  templateUrl: './enemy.component.html',
  styleUrl: './enemy.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '(document:click)': 'menuOpen.set(false)' },
})
export class EnemyComponent {
  private readonly enemyService = inject(EnemyService);
  private readonly navigation = inject(NavigationService);
  private readonly panel = inject(PanelService);
  private readonly popover = inject(PopoverService);
  private readonly toast = inject(ToastService);

  protected readonly schema = toSignal(this.enemyService.schema$, { initialValue: 'loading' as const });
  /** undefined while loading, null when it does not exist. */
  private readonly result = toSignal(inject(ActivatedRoute).paramMap.pipe(
    map(params => params.get('id')),
    distinctUntilChanged(),
    switchMap(id => id ? this.enemyService.getEnemyById(id).pipe(startWith(undefined)) : of(null)),
  ));
  private readonly mainAttributes = toSignal(from(inject(RulesService).getRulesConfig()).pipe(
    map(config => (config?.allowedAttributes ?? []).filter(a => a.group === 'main').map(a => a.shortCode)),
    catchError(() => of([] as string[])),
  ), { initialValue: [] as string[] });
  private readonly combatants = toSignal(inject(CombatService).getCombatants(), { initialValue: [] as Combatant[] });

  protected readonly notFound = computed(() => this.result() === null);
  protected readonly loadFailed = computed(() => this.result() === 'error');
  protected readonly fields = computed(() => {
    const schema = this.schema();
    return schema && typeof schema !== 'string' ? schema : null;
  });
  protected readonly enemy = computed<Enemy | null>(() => {
    const result = this.result();
    return result && result !== 'error' && this.fields() ? result : null;
  });
  protected readonly sections = computed(() => this.fields() ? enemySections(this.fields()!, this.mainAttributes()) : []);
  protected readonly unknown = computed(() => {
    const stats = unknownStats(this.fields() ?? { fields: [] }, this.enemy()?.stats ?? {});
    return Object.keys(stats).length ? stats : null;
  });
  protected readonly fighting = computed(() => this.combatants().filter(c => c.enemyId === this.enemy()?.id).length);

  /** The section being edited, or the head. */
  protected readonly editing = signal<string | null>(null);
  protected readonly menuOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  constructor() {
    let shown: string | undefined;
    effect(() => {
      const enemy = this.enemy();
      this.navigation.setPageLabel(enemy?.name ?? 'Gegner', '/enemies');
      if (enemy?.id !== shown) {
        shown = enemy?.id;
        untracked(() => this.editing.set(null));
      }
    });
  }

  protected setEditing(key: string, editing: boolean): void {
    this.editing.set(editing ? key : null);
  }

  protected editHead(): void {
    this.error.set('');
    this.editing.set(HEAD);
  }

  protected async saveHead(name: string, category: string): Promise<void> {
    const enemy = this.enemy();
    if (!enemy || !name.trim() || this.saving()) return;
    this.saving.set(true);
    const { success } = await this.enemyService.store({ name, category, stats: enemy.ownStats }, enemy.id);
    this.saving.set(false);
    if (success) this.editing.set(null);
    else this.error.set('Speichern ist fehlgeschlagen.');
  }

  protected toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen.update(open => !open);
  }

  protected toCombat(enemy: Enemy): void {
    if (!this.panel.openView('Zum Kampf hinzufügen', AddCombatantsComponent, { enemyId: enemy.id })) {
      this.toast.show('Erst das Formular speichern oder abbrechen.');
    }
  }

  protected editImage(enemy: Enemy): void {
    this.popover.showPopover<ImagePickerProps>('Bild wählen', UiImagePickerComponent, {
      entityType: 'enemy', entityId: enemy.id, role: 'cover', currentId: enemy.imageId,
    });
  }

  protected createNpc(enemy: Enemy): void {
    this.popover.showPopover('Als NSC anlegen', CreateNpcComponent, { enemy });
  }

  protected createVariant(base: Enemy): void {
    this.popover.showPopover(`Variante von ${base.name}`, EditEnemyComponent, { base });
  }

  protected remove(enemy: Enemy): void {
    this.popover.showPopover('Gegner löschen', DeleteEnemyComponent, { enemy });
  }

  protected retrySchema(): void {
    void this.enemyService.getSchema();
  }
}
