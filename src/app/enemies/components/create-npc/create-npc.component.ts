import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { PersonSplit } from '@the-eighth/stat-blocks';

import type { Enemy } from '../../models/enemy';
import type { PopoverChild } from '../../../shared';
import { EnemyService } from '../../services/enemy.service';

/**
 * "Create NPC from enemy": names the person, says where the values go, and
 * creates it. The person is a copy, not linked to the enemy afterwards.
 */
@Component({
  selector: 'app-create-npc',
  templateUrl: './create-npc.component.html',
  styleUrl: './create-npc.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class CreateNpcComponent implements OnInit, PopoverChild {
  private enemyService = inject(EnemyService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  @Input() props: { enemy: Enemy };
  @Output() dismissPopover = new EventEmitter<boolean>();

  failed = false;
  markdownAsInfo = false;
  name = '';
  saving = false;
  split: PersonSplit | null = null;
  previewFailed = false;
  private previewRequest = 0;


  ngOnInit(): void {
    this.name = this.props.enemy.name;
    this.refresh();
  }


  get attributeCodes(): string {
    return (this.split?.attributes ?? []).map((attribute) => attribute.type.toUpperCase()).join(', ');
  }


  get combatKeys(): string[] {
    return Object.keys(this.split?.combatStats ?? {});
  }


  async refresh(): Promise<void> {
    const request = ++this.previewRequest;
    this.split = null;
    this.previewFailed = false;
    const split = await this.enemyService.npcSplit(this.props.enemy, { markdownAsInfo: this.markdownAsInfo });
    if (request !== this.previewRequest) return;
    this.split = split;
    this.previewFailed = !split;
    this.cdr.markForCheck();
  }


  async create(): Promise<void> {
    if (!this.name.trim() || this.saving || !this.split) return;
    this.saving = true;
    const id = await this.enemyService.createNpc(this.props.enemy, this.name, { markdownAsInfo: this.markdownAsInfo });
    this.saving = false;
    this.failed = !id;
    if (!id) {
      this.cdr.markForCheck();
      return;
    }
    this.dismissPopover.emit(true);
    this.router.navigate(['/people', id]);
  }
}
