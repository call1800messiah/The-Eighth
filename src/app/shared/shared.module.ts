import { NgModule } from '@angular/core';
import { CommonModule, NgOptimizedImage } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { ImageCropperModule } from 'ngx-img-cropper';

import { AvatarComponent } from './components/avatar/avatar.component';
import { DeleteImageComponent } from './components/delete-image/delete-image.component';
import { EditImageComponent } from './components/edit-image/edit-image.component';
import { AudioPlayerListComponent } from './components/audio-player-list/audio-player-list.component';
import { AudioPlayerComponent } from './components/audio-player/audio-player.component';
import { EditInfoComponent } from './components/edit-info/edit-info.component';
import { SelectOnFocusDirective } from './directives/select-on-focus.directive';
import { BarComponent } from './components/bar/bar.component';
import { EditAttributeComponent } from './components/edit-attribute/edit-attribute.component';
import { InfoBoxComponent } from './components/info-box/info-box.component';
import { EstimatedAgePipe } from './pipes/estimated-age.pipe';
import { CalendarDatePipe } from './pipes/calendar-date.pipe';
import { DateInputComponent } from './components/date-input/date-input.component';
import { InGameDateComponent } from './components/in-game-date/in-game-date.component';
import { PlainTextPipe } from './pipes/plain-text.pipe';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { EntityLinkDirective } from './directives/entity-link.directive';
import { FocusOnInitDirective } from './directives/focus-on-init.directive';
import { ImageFallbackDirective } from './directives/image-fallback.directive';
import { TimelineComponent } from './components/timeline/timeline.component';
import { EditEventComponent } from './components/edit-event/edit-event.component';
import { UnlockButtonComponent } from './components/unlock-button/unlock-button.component';
import { ProgressBarComponent } from './components/progress-bar/progress-bar.component';
import { BoxGridComponent } from './components/box-grid/box-grid.component';
import { TopBarFilterComponent } from './components/top-bar-filter/top-bar-filter.component';
import { ContainerComponent } from './components/container/container.component';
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
import { ContextMenuComponent } from './components/context-menu/context-menu.component';
import { EditAccessComponent } from './components/edit-access/edit-access.component';
import { EditTagsComponent } from './components/edit-tags/edit-tags.component';
import { AccessIndicatorComponent } from './components/access-indicator/access-indicator.component';
import { LoadingTriggerComponent } from './components/loading-trigger/loading-trigger.component';
import { BarAttributesComponent } from './components/bar-attributes/bar-attributes.component';
import { TabsComponent } from './components/tabs/tabs.component';
import { TabPanelComponent } from './components/tabs/tab-panel.component';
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
    AvatarComponent,
    BacklinksComponent,
    BarComponent,
    BarAttributesComponent,
    BoxGridComponent,
    DateInputComponent,
    ContainerComponent,
    DashboardComponent,
    DraftBannerComponent,
    UploadImagesComponent,
    ImageStripComponent,
    EditAttributeComponent,
    EditEventComponent,
    DeleteImageComponent,
    EditImageComponent,
    EditInfoComponent,
    EstimatedAgePipe,
    FocusOnInitDirective,
    InfoBoxComponent,
    LoadingTriggerComponent,
    StatBlockComponent,
    StatFieldsComponent,
    PlainTextPipe,
    ProgressBarComponent,
    SelectOnFocusDirective,
    TimelineComponent,
    TopBarFilterComponent,
    UnlockButtonComponent,
    ContextMenuComponent,
    EditAccessComponent,
    EditTagsComponent,
    AccessIndicatorComponent,
    TabsComponent,
    TabPanelComponent,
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
    AccessIndicatorComponent,
    AudioPlayerListComponent,
    AvatarComponent,
    BacklinksComponent,
    BarComponent,
    BarAttributesComponent,
    BoxGridComponent,
    CalendarDatePipe,
    DateInputComponent,
    InGameDateComponent,
    ContainerComponent,
    ContextMenuComponent,
    DashboardComponent,
    DraftBannerComponent,
    TagPickerComponent,
    UploadImagesComponent,
    ImageStripComponent,
    EditAccessComponent,
    EditAttributeComponent,
    DeleteImageComponent,
    EditImageComponent,
    EditInfoComponent,
    EditTagsComponent,
    EstimatedAgePipe,
    FocusOnInitDirective,
    FontAwesomeModule,
    FormsModule,
    InfoBoxComponent,
    LoadingTriggerComponent,
    LightboxComponent,
    MarkdownComponent,
    StatBlockComponent,
    StatFieldsComponent,
    NgOptimizedImage,
    PlainTextPipe,
    ProgressBarComponent,
    ReactiveFormsModule,
    RichTextEditorComponent,
    SelectOnFocusDirective,
    TabsComponent,
    TabPanelComponent,
    TimelineComponent,
    TopBarFilterComponent,
    UnlockButtonComponent,
  ],
})
export class SharedModule { }
