import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';

/**
 * Dev-only page (/dev/ui) showing every te-* control and type style, to
 * compare with docs/design/components/{Button,FormField,TokenField}/preview.html.
 */
@Component({
  selector: 'app-ui-preview',
  templateUrl: './ui-preview.component.html',
  styleUrl: './ui-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiPreviewComponent implements AfterViewInit {
  private readonly partial = viewChild.required<ElementRef<HTMLInputElement>>('partial');

  ngAfterViewInit(): void {
    this.partial().nativeElement.indeterminate = true;
  }
}
