import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import Konva from 'konva';

import { CombatMapComponent } from './combat-map.component';
import { CombatMap, CombatMapService } from '../../services/combat-map.service';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { CombatMapPickerComponent } from '../combat-map-picker/combat-map-picker.component';
import type { Combatant } from '../../models/combatant';

describe('CombatMapComponent', () => {
  let fixture: ComponentFixture<CombatMapComponent>;
  let component: CombatMapComponent;
  let map$: BehaviorSubject<CombatMap | null>;
  let tokens$: BehaviorSubject<Map<string, { x: number; y: number }>>;
  let maps: any;
  let user$: BehaviorSubject<any>;
  let popover: jasmine.SpyObj<PopoverService>;

  const combatant = (id: string, extra: Partial<Combatant> = {}): Combatant =>
    ({ id, active: true, initiative: 0, attributes: [], hasActed: false, name: id, ...extra });

  const stage = () => (component as any).stage as Konva.Stage;
  const token = (id: string) => stage().findOne(`#${id}`) as Konva.Group;

  beforeEach(async () => {
    map$ = new BehaviorSubject<CombatMap | null>({
      id: 'm1', imageId: null, imageUrl: null, imagePath: null, size: { width: 1000, height: 600 },
      grid: { enabled: true, size: 50, offsetX: 0, offsetY: 0 },
    });
    tokens$ = new BehaviorSubject(new Map([['placed', { x: 525, y: 325 }]]));
    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    maps = {
      getMap: () => map$,
      getTokenPositions: () => tokens$,
      moveToken: jasmine.createSpy('moveToken').and.returnValue(Promise.resolve(true)),
      updateGrid: jasmine.createSpy('updateGrid').and.returnValue(Promise.resolve(true)),
    };
    popover = jasmine.createSpyObj('PopoverService', ['showPopover']);
    await TestBed.configureTestingModule({
      imports: [CombatMapComponent],
      providers: [
        { provide: CombatMapService, useValue: maps },
        { provide: AuthService, useValue: { user$ } },
        { provide: PopoverService, useValue: popover },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CombatMapComponent);
    component = fixture.componentInstance;
    fixture.nativeElement.style.display = 'block';
    fixture.nativeElement.style.width = '800px';
    component.combatants = [
      combatant('placed'),
      combatant('ork-1', { name: 'Ork' }),
      combatant('ork-2', { name: 'Ork Hauptmann', active: false }),
      combatant('alrik', { name: undefined, person: { id: 'p1', name: 'Alrik von Gareth', pc: true, owner: 'someone' } as any }),
    ];
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('draws a token per combatant: placed ones where stored, the rest in the staging row', () => {
    expect(token('placed').position()).toEqual({ x: 525, y: 325 });
    expect(token('ork-1').position()).toEqual({ x: 25, y: 25 });
    expect(token('ork-2').position()).toEqual({ x: 75, y: 25 });
    expect(token('alrik').position()).toEqual({ x: 125, y: 25 });
  });

  it('shows initials without a portrait and dims inactive combatants', () => {
    const texts = token('ork-2').find('Text').map(node => (node as Konva.Text).text());
    expect(texts).toEqual(['OH', 'Ork Hauptmann']);
    expect(token('ork-2').opacity()).toBeLessThan(1);
    expect(token('ork-1').opacity()).toBe(1);
  });

  it('shows players only first names unless they may see more', () => {
    user$.next({ id: 'player', isGM: false });
    const label = () => token('alrik').find('Text').map(node => (node as Konva.Text).text()).pop();
    expect(label()).toBe('Alrik');
    user$.next({ id: 'player', isGM: false, viewName: true });
    expect(label()).toBe('Alrik von Gareth');
  });

  it('lets only the GM drag tokens', () => {
    expect(token('ork-1').draggable()).toBeTrue();
    user$.next({ id: 'player', isGM: false });
    expect(token('ork-1').draggable()).toBeFalse();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#map-grid-size')).toBeNull();
  });

  it('snaps a dropped token to the grid and stores it', () => {
    const ork = token('ork-1');
    ork.fire('dragstart');
    ork.position({ x: 212, y: 140 });
    ork.fire('dragend');
    expect(ork.position()).toEqual({ x: 225, y: 125 });
    expect(maps.moveToken).toHaveBeenCalledWith('ork-1', { x: 225, y: 125 });
  });

  it('drops freely without a grid, but not off the map', () => {
    map$.next({ ...map$.value!, grid: { ...map$.value!.grid, enabled: false } });
    const ork = token('ork-1');
    ork.fire('dragstart');
    ork.position({ x: 1212, y: 140 });
    ork.fire('dragend');
    expect(maps.moveToken).toHaveBeenCalledWith('ork-1', { x: 1000, y: 140 });
  });

  it('moves tokens when another device moves them', async () => {
    tokens$.next(new Map([['placed', { x: 25, y: 575 }]]));
    // A short animation on requestAnimationFrame, which fakeAsync does not drive.
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(token('placed').position()).toEqual({ x: 25, y: 575 });
  });

  it('fits the map below what floats over it, and keeps the viewer\'s own zoom when only that changes', async () => {
    const frame = () => new Promise(resolve => setTimeout(resolve, 50));
    await frame();
    const overlay: HTMLElement = fixture.nativeElement.querySelector('.overlay');
    overlay.innerHTML = '<div style="width: 200px; height: 90px"></div>';
    await frame();
    const covered = overlay.offsetTop + overlay.offsetHeight;
    expect(covered).toBeGreaterThanOrEqual(90);
    expect(stage().y()).toBeGreaterThanOrEqual(covered);

    component.zoom(2);
    const view = stage().position();
    overlay.innerHTML = '<div style="width: 200px; height: 120px"></div>';
    await frame();
    expect(stage().position()).toEqual(view);
  });

  it('removes the token of a removed combatant', () => {
    component.combatants = component.combatants!.filter(c => c.id !== 'ork-1');
    component.ngOnChanges();
    expect(token('ork-1')).toBeUndefined();
  });

  it('draws the grid, and none when it is off', () => {
    const lines = () => (component as any).mapLayer.find('Line').length;
    expect(lines()).toBe(21 + 13);
    map$.next({ ...map$.value!, grid: { ...map$.value!.grid, enabled: false } });
    expect(lines()).toBe(0);
  });

  it('previews grid edits at once and saves them once typing stops', fakeAsync(() => {
    component.editGrid({ size: 40 });
    component.editGrid({ size: 45 });
    expect(token('ork-1').position()).toEqual({ x: 22.5, y: 22.5 });
    tick(400);
    expect(maps.updateGrid).toHaveBeenCalledTimes(1);
    expect(maps.updateGrid).toHaveBeenCalledWith(jasmine.objectContaining({ size: 45 }));
    tick();
  }));

  it('ignores impossible cell sizes', () => {
    component.editGrid({ size: 3 });
    component.editGrid({ size: NaN });
    expect(component.gridDraft.size).toBe(50);
  });

  it('opens the map picker with the current map', () => {
    map$.next({ ...map$.value!, imageId: 'img1' });
    component.chooseMap();
    expect(popover.showPopover).toHaveBeenCalledWith('Karte wählen', CombatMapPickerComponent, { currentImageId: 'img1' });
  });

  it('rings the token on turn in gold and the viewer\'s own in teal', () => {
    const ring = (id: string) => token(id).find('Circle').map(node => (node as Konva.Circle).stroke()).filter(Boolean);
    const before = ring('ork-1');
    component.activeId = 'ork-1';
    component.ngOnChanges();
    expect(ring('ork-1')).not.toEqual(before);
    const foreign = ring('alrik');
    user$.next({ id: 'someone', isGM: false });
    expect(ring('alrik')).not.toEqual(foreign);
  });

  it('opens the grid settings on demand', () => {
    expect(fixture.nativeElement.querySelector('#map-grid-size')).toBeNull();
    fixture.nativeElement.querySelector('.grid-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#map-grid-size')).not.toBeNull();
  });

  it('players see neither the picker nor the grid settings', () => {
    user$.next({ id: 'player', isGM: false });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Karte wählen');
    expect(fixture.nativeElement.textContent).not.toContain('Raster einstellen');
  });

  it('fits the whole map into view', () => {
    const view = stage();
    component.zoom(3);
    component.fit();
    const right = view.x() + 1000 * view.scaleX();
    expect(view.x()).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(view.width());
  });
});
