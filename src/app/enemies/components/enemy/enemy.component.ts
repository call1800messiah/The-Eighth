import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription, combineLatest, of } from 'rxjs';
import { map, startWith, switchMap } from 'rxjs/operators';
import { faBars } from '@fortawesome/free-solid-svg-icons';
import type { EnemySchemaState } from '../../../core/services/enemy-schema.service';

import type { Enemy } from '../../models/enemy';
import type { Menu } from '../../../shared/models/menu';
import { EnemyService } from '../../services/enemy.service';
import { PopoverService } from '../../../core/services/popover.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { UtilService } from '../../../core/services/util.service';
import { ConfigService } from '../../../core/services/config.service';
import { EditImageComponent } from '../../../shared/components/edit-image/edit-image.component';
import { EditEnemyComponent } from '../edit-enemy/edit-enemy.component';
import { DeleteEnemyComponent } from '../delete-enemy/delete-enemy.component';
import { CreateNpcComponent } from '../create-npc/create-npc.component';

@Component({
  selector: 'app-enemy',
  templateUrl: './enemy.component.html',
  styleUrls: ['./enemy.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EnemyComponent implements OnInit, OnDestroy {
  private enemyService = inject(EnemyService);
  private navigation = inject(NavigationService);
  private popover = inject(PopoverService);
  private route = inject(ActivatedRoute);
  private util = inject(UtilService);
  private cdr = inject(ChangeDetectorRef);

  enemy: Enemy;
  faBars = faBars;
  menu: Menu;
  menuOpen = false;
  notFound = false;
  loadFailed = false;
  schema: EnemySchemaState = 'loading';
  private subscription = new Subscription();


  ngOnInit(): void {
    this.subscription.add(combineLatest([
      this.enemyService.schema$,
      this.route.paramMap.pipe(
        map((params) => params.get('id')),
        switchMap(id => id ? this.enemyService.getEnemyById(id).pipe(startWith(undefined)) : of(null)),
      ),
    ]).subscribe(([schema, result]) => {
      this.schema = schema;
      this.notFound = result === null;
      this.loadFailed = result === 'error';
      const enemy = result && result !== 'error' && schema && typeof schema !== 'string' ? result : undefined;
      if (this.enemy && !enemy) {
        this.navigation.setPageLabel('Gegner', '/enemies');
        this.menuOpen = false;
        this.menu = undefined;
      }
      this.enemy = enemy;
      if (enemy) {
        this.navigation.setPageLabel(enemy.name, enemy.base ? `/enemies/${enemy.base.id}` : '/enemies');
        this.menu = this.buildMenu(enemy);
      }
      this.cdr.markForCheck();
    }));
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }


  toggleMenu(e: Event): void {
    e.preventDefault();
    this.menuOpen = !this.menuOpen;
  }

  retrySchema(): void {
    void this.enemyService.getSchema();
  }


  private buildMenu(enemy: Enemy): Menu {
    // The page is GM-only (RLS), so no action needs restricting further.
    const actions = [
      { label: 'Bild ändern', action: () => this.editImage() },
      { label: 'Daten ändern', action: () => this.popover.showPopover(this.enemy.name, EditEnemyComponent, { enemy: this.enemy }) },
    ];
    if (!enemy.parentId) {
      actions.push({
        label: 'Variante anlegen',
        action: () => this.popover.showPopover(`Variante von ${this.enemy.name}`, EditEnemyComponent, { base: this.enemy }),
      });
    }
    actions.push({ label: 'NPC daraus erstellen', action: () => this.popover.showPopover('NPC erstellen', CreateNpcComponent, { enemy: this.enemy }) });
    actions.push({ label: 'Löschen', action: () => this.popover.showPopover('Gegner löschen', DeleteEnemyComponent, { enemy: this.enemy }) });
    return { actions };
  }


  private editImage(): void {
    this.popover.showPopover('Bild ändern', EditImageComponent, {
      bucket: 'enemies',
      cropperSettings: ConfigService.imageSettings.person,
      imageName: this.util.slugify(this.enemy.name),
      imageUrl: this.enemy.image,
      updateRef: {
        attribute: 'image',
        collection: EnemyService.collection,
        id: this.enemy.id,
      },
    });
  }
}
