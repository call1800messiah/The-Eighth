import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
import { faPen, faTrash, faUserLock } from '@fortawesome/free-solid-svg-icons';

import type { EditSceneProps } from '../../models';
import type { TaggedImage } from '../../../core/models/image';
import type { EditAccessProps } from '../../../shared';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditSceneComponent } from '../edit-scene/edit-scene.component';
import { EditAccessComponent } from '../../../shared/components/edit-access/edit-access.component';
import { DeleteImageComponent } from '../../../shared/components/delete-image/delete-image.component';



@Component({
  selector: 'app-scenes',
  templateUrl: './scenes.component.html',
  styleUrls: ['./scenes.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ScenesComponent {
  private auth = inject(AuthService);
  private popover = inject(PopoverService);

  @Input() scenes: TaggedImage[] = [];
  faPen = faPen;
  faTrash = faTrash;
  faUserLock = faUserLock;



  canManage(scene: TaggedImage): boolean {
    const user = this.auth.user;
    return !!user && (user.isGM || user.id === scene.owner);
  }


  edit(scene: TaggedImage) {
    this.popover.showPopover<EditSceneProps>('Szene bearbeiten', EditSceneComponent, { image: scene });
  }


  editAccess(scene: TaggedImage) {
    this.popover.showPopover<EditAccessProps>('Zugriff regeln', EditAccessComponent, {
      collection: 'images',
      documentId: scene.id,
      ownerId: scene.owner,
    });
  }


  /** Asks first, naming where the image is used; deleting happens in the popover. */
  remove(scene: TaggedImage) {
    this.popover.showPopover('Szene löschen', DeleteImageComponent, { image: scene });
  }
}
