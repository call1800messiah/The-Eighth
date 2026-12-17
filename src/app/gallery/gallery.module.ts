import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SharedModule } from '../shared/shared.module';
import { GalleryRoutingModule } from './gallery-routing.module';
import { GalleryComponent } from './components/gallery/gallery.component';
import { GalleryFilterComponent } from './components/gallery-filter/gallery-filter.component';
import { LightboxComponent } from './components/lightbox/lightbox.component';



@NgModule({
  declarations: [
    GalleryComponent,
    GalleryFilterComponent,
    LightboxComponent,
  ],
  imports: [
    CommonModule,
    GalleryRoutingModule,
    SharedModule,
  ],
})
export class GalleryModule { }
