import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToastService } from '../../../core/services/toast.service';
import { InventoryService } from '../../services/inventory.service';
import { InventoryRowComponent } from './inventory-row.component';

describe('InventoryRowComponent', () => {
  let fixture: ComponentFixture<InventoryRowComponent>;
  let store: jasmine.Spy;
  let toast: jasmine.SpyObj<ToastService>;
  const potion = { id: 'i1', name: 'Heiltrank', character: 'Katun', amount: 3, owner: 'u' };
  const shown = () => fixture.nativeElement.querySelector('.amount').textContent.trim();
  const button = (label: string) => fixture.nativeElement.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;

  beforeEach(() => {
    store = jasmine.createSpy('store').and.resolveTo({ success: true });
    toast = jasmine.createSpyObj('ToastService', ['show']);
    TestBed.configureTestingModule({
      declarations: [InventoryRowComponent],
      providers: [{ provide: InventoryService, useValue: { store } }, { provide: ToastService, useValue: toast }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(InventoryRowComponent);
    fixture.componentRef.setInput('item', potion);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();
  });

  it('adds up quick clicks and saves one after the other, the last amount last', async () => {
    const finish: (() => void)[] = [];
    store.and.callFake(() => new Promise(resolve => finish.push(() => resolve({ success: true }))));
    for (let i = 0; i < 3; i++) button('Heiltrank: eins mehr').click();
    fixture.detectChanges();
    expect(shown()).toBe('6');
    expect(store).toHaveBeenCalledOnceWith({ amount: 4 }, 'i1');

    // The live row for the first save must not reset what was clicked since.
    fixture.componentRef.setInput('item', { ...potion, amount: 4 });
    fixture.detectChanges();
    expect(shown()).toBe('6');

    finish[0]();
    await Promise.resolve(); await Promise.resolve();
    expect(store.calls.mostRecent().args).toEqual([{ amount: 6 }, 'i1']);
    finish[1]();
    await fixture.whenStable();
    expect(store).toHaveBeenCalledTimes(2);

    fixture.componentRef.setInput('item', { ...potion, amount: 9 });
    fixture.detectChanges();
    expect(shown()).toBe('9');
  });

  it('goes back to the stored amount and says so when a save fails', async () => {
    store.and.resolveTo({ success: false });
    await fixture.componentInstance.set(2);
    fixture.detectChanges();
    expect(shown()).toBe('3');
    expect(toast.show).toHaveBeenCalledTimes(1);
  });

  it('takes a typed amount once, and only whole numbers from 0', () => {
    const enter = (text: string) => { fixture.componentInstance.type(); fixture.componentInstance.enter(text); };
    enter('-1'); enter('2.5'); enter(' ');
    expect(store).not.toHaveBeenCalled();
    enter('0');
    fixture.componentInstance.enter('0'); // the blur after Enter
    expect(store).toHaveBeenCalledOnceWith({ amount: 0 }, 'i1');
  });

  it('hands the amount shown to the form, also before it is stored', () => {
    store.and.returnValue(new Promise(() => {}));
    const edited: any[] = [];
    fixture.componentInstance.edit.subscribe(item => edited.push(item));
    button('Heiltrank: eins mehr').click();
    fixture.detectChanges();
    button('Heiltrank bearbeiten').click();
    expect(edited).toEqual([{ ...potion, amount: 4 }]);
  });

  it('keeps what is being typed when the amount changes elsewhere', () => {
    const field = () => fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const change = (amount: number) => {
      fixture.componentRef.setInput('item', { ...potion, amount });
      fixture.detectChanges();
    };
    fixture.componentInstance.type();
    fixture.detectChanges();
    field().value = '7';
    change(4);
    expect(field().value).toBe('7');
    fixture.componentInstance.enter(field().value);
    expect(store).toHaveBeenCalledOnceWith({ amount: 7 }, 'i1');
  });

  it('leaves a change from elsewhere alone when nothing was typed', () => {
    fixture.componentInstance.type();
    fixture.componentRef.setInput('item', { ...potion, amount: 4 });
    fixture.componentInstance.enter('3');
    expect(store).not.toHaveBeenCalled();
  });

  it('offers no buttons to someone who may not edit', () => {
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(shown()).toBe('3');
  });
});
