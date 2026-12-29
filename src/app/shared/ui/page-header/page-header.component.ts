import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

import { ImageFallbackDirective } from '../../directives/image-fallback.directive';

export interface PageCrumb {
  label: string;
  link: string;
}

export interface PageFact {
  label: string;
  value: string;
  /** Shown instead of the value, separated by commas. */
  links?: PageCrumb[];
}

/**
 * The top of a place or quest page: image with the path and name (or, without
 * an image, path and name alone), kind, actions, one line of facts.
 * docs/design/components/PageHeader.
 */
@Component({
  selector: 'ui-page-header',
  imports: [ImageFallbackDirective, NgTemplateOutlet, RouterLink],
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiPageHeaderComponent {
  readonly title = input.required<string>();
  readonly imageUrl = input<string | null | undefined>(null);
  readonly crumbs = input<PageCrumb[]>([]);
  readonly kind = input<{ label: string; variant: 'place' | 'quest' } | null>(null);
  readonly facts = input<PageFact[]>([]);
}
