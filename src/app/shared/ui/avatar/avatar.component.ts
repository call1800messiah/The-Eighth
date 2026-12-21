import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * A round portrait where the name is not needed or sits beside it; initials
 * without one. docs/design/components/Avatar.
 */
@Component({
  selector: 'ui-avatar',
  template: `
    <span class="ui-avatar" [class.ui-avatar--lg]="size() === 'lg'" role="img"
      [attr.aria-label]="name()" [title]="name()">
      @if (imageUrl(); as url) {
        <img [src]="url" alt="" loading="lazy" />
      } @else {
        {{ initials() }}
      }
    </span>
  `,
  styleUrl: './avatar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiAvatarComponent {
  readonly name = input.required<string>();
  readonly imageUrl = input<string | null | undefined>(null);
  readonly size = input<'sm' | 'lg'>('sm');

  protected readonly initials = computed(() => this.name().trim().split(/\s+/).slice(0, 2)
    .map(word => word.charAt(0).toUpperCase()).join(''));
}
