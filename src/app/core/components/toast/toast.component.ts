import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';

import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-toast',
  templateUrl: './toast.component.html',
  styleUrls: ['./toast.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ToastComponent {
  readonly toastService = inject(ToastService);
  readonly toasts$ = this.toastService.toasts$;
  readonly faXmark = faXmark;
}
