import { NgModule } from '@angular/core';
import { CommonModule, NgOptimizedImage } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { ImageCropperModule } from 'ngx-img-cropper';

import { DeleteImageComponent } from './components/delete-image/delete-image.component';
import { EditImageComponent } from './components/edit-image/edit-image.component';
import { AudioPlayerListComponent } from './components/audio-player-list/audio-player-list.component';
import { AudioPlayerComponent } from './components/audio-player/audio-player.component';
import { SelectOnFocusDirective } from './directives/select-on-focus.directive';
import { EstimatedAgePipe } from './pipes/estimated-age.pipe';
import { CalendarDatePipe } from './pipes/calendar-date.pipe';
import { DateInputComponent } from './components/date-input/date-input.component';
import { InGameDateComponent } from './components/in-game-date/in-game-date.component';
import { PlainTextPipe } from './pipes/plain-text.pipe';
import { EntityLinkDirective } from './directives/entity-link.directive';
import { ImageFallbackDirective } from './directives/image-fallback.directive';
import { UnlockButtonComponent } from './components/unlock-button/unlock-button.component';
import { IconComponent } from './icon/icon.component';
import { UiAccessComponent } from './ui/access/access.component';
import { UiAccessPopoverComponent } from './ui/access-popover/access-popover.component';
import { UiEnergyBarComponent } from './ui/energy-bar/energy-bar.component';
import { UiEnergyStripComponent } from './ui/energy-strip/energy-strip.component';
import { UiValueButtonComponent } from './ui/value-button/value-button.component';
import { UiStepperComponent } from './ui/stepper/stepper.component';
import { UiRuleRowComponent } from './ui/rule-row/rule-row.component';
import { UiRollModifierComponent } from './ui/roll-modifier/roll-modifier.component';
import { UiLastRollComponent } from './ui/last-roll/last-roll.component';
import { UiValuesComponent } from './ui/values/values.component';
import { UiImagePickerComponent } from './ui/image-picker/image-picker.component';
import { UiInfoAddComponent } from './ui/info-add/info-add.component';
import { UiInfoWidgetComponent } from './ui/info-widget/info-widget.component';
import { UiFilterChipsComponent } from './ui/filter-chips/filter-chips.component';
import { UiTokenFieldComponent } from './ui/token-field/token-field.component';
import { UiAvatarComponent } from './ui/avatar/avatar.component';
import { UiPageHeaderComponent } from './ui/page-header/page-header.component';
import { UiTreeComponent } from './ui/tree/tree.component';
import { UiTimelineComponent } from './ui/timeline/timeline.component';
import { UiImageGridComponent } from './ui/image-grid/image-grid.component';
import { UiImageWidgetComponent } from './ui/image-widget/image-widget.component';
import { EditAccessComponent } from './components/edit-access/edit-access.component';
import { LoadingTriggerComponent } from './components/loading-trigger/loading-trigger.component';
import { RichTextEditorComponent } from './components/rich-text-editor/rich-text-editor.component';
import { LightboxComponent } from '../gallery/components/lightbox/lightbox.component';
import { MarkdownComponent } from './components/markdown/markdown.component';
import { StatFieldsComponent } from './components/stat-fields/stat-fields.component';
import { StatBlockComponent } from './components/stat-block/stat-block.component';
import { BacklinksComponent } from './components/backlinks/backlinks.component';
import { DraftBannerComponent } from './components/draft-banner/draft-banner.component';
import { TagPickerComponent } from './components/tag-picker/tag-picker.component';
import { UploadImagesComponent } from './components/upload-images/upload-images.component';
import { ImageStripComponent } from './components/image-strip/image-strip.component';



@NgModule({
  declarations: [
    AudioPlayerComponent,
    AudioPlayerListComponent,
    BacklinksComponent,
    DateInputComponent,
    DraftBannerComponent,
    UploadImagesComponent,
    ImageStripComponent,
    DeleteImageComponent,
    EditImageComponent,
    EstimatedAgePipe,
    LoadingTriggerComponent,
    StatBlockComponent,
    StatFieldsComponent,
    PlainTextPipe,
    SelectOnFocusDirective,
    UnlockButtonComponent,
    EditAccessComponent,
  ],
  imports: [
    LightboxComponent,
    ImageFallbackDirective,
    CalendarDatePipe,
    InGameDateComponent,
    TagPickerComponent,
    EntityLinkDirective,
    MarkdownComponent,
    UiEnergyBarComponent,
    UiEnergyStripComponent,
    UiValueButtonComponent,
    UiStepperComponent,
    UiRuleRowComponent,
    UiRollModifierComponent,
    UiLastRollComponent,
    UiValuesComponent,
    UiImagePickerComponent,
    UiInfoAddComponent,
    UiInfoWidgetComponent,
    RichTextEditorComponent,
    UiAccessPopoverComponent,
    UiImageWidgetComponent,
    UiImageGridComponent,
    UiTimelineComponent,
    UiTreeComponent,
    UiAccessComponent,
    UiAvatarComponent,
    UiFilterChipsComponent,
    UiTokenFieldComponent,
    UiPageHeaderComponent,
    IconComponent,
    CommonModule,
    FontAwesomeModule,
    FormsModule,
    ReactiveFormsModule,
    ImageCropperModule,
    RouterModule,
    NgOptimizedImage,
  ],
  exports: [
    EntityLinkDirective,
    UiEnergyBarComponent,
    UiEnergyStripComponent,
    UiValueButtonComponent,
    UiStepperComponent,
    UiRuleRowComponent,
    UiRollModifierComponent,
    UiLastRollComponent,
    UiValuesComponent,
    UiImagePickerComponent,
    UiInfoAddComponent,
    UiInfoWidgetComponent,
    UiAccessPopoverComponent,
    UiImageGridComponent,
    UiImageWidgetComponent,
    UiTimelineComponent,
    UiTreeComponent,
    UiAccessComponent,
    UiAvatarComponent,
    UiFilterChipsComponent,
    UiTokenFieldComponent,
    UiPageHeaderComponent,
    IconComponent,
    ImageFallbackDirective,
    AudioPlayerListComponent,
    BacklinksComponent,
    CalendarDatePipe,
    DateInputComponent,
    InGameDateComponent,
    DraftBannerComponent,
    TagPickerComponent,
    UploadImagesComponent,
    ImageStripComponent,
    EditAccessComponent,
    DeleteImageComponent,
    EditImageComponent,
    EstimatedAgePipe,
    FontAwesomeModule,
    FormsModule,
    LoadingTriggerComponent,
    LightboxComponent,
    MarkdownComponent,
    StatBlockComponent,
    StatFieldsComponent,
    NgOptimizedImage,
    PlainTextPipe,
    ReactiveFormsModule,
    RichTextEditorComponent,
    SelectOnFocusDirective,
    UnlockButtonComponent,
  ],
})
export class SharedModule { }
