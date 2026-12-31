import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { EditCampaignComponent } from './edit-campaign.component';
import { CampaignService } from '../../services/campaign.service';

describe('EditCampaignComponent', () => {
  let component: EditCampaignComponent;
  let fixture: ComponentFixture<EditCampaignComponent>;
  let store: jasmine.Spy;
  let closed: jasmine.Spy;

  beforeEach(() => {
    store = jasmine.createSpy('store').and.resolveTo({ success: true });
    closed = jasmine.createSpy('closed');
    TestBed.configureTestingModule({
      declarations: [EditCampaignComponent],
      providers: [{ provide: CampaignService, useValue: { store } }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(EditCampaignComponent);
    component = fixture.componentInstance;
    component.props = { id: 'c1', date: { day: 1, precision: 'day' }, ship: 'Isidas Hoffnung', captain: 'Niothia', crewcount: 89, xp: 0 } as any;
    component.dismissPopover.subscribe(closed);
    fixture.detectChanges();
  });

  const type = (name: string, value: any) => {
    component.campaignForm.get(name)!.setValue(value);
    component.campaignForm.get(name)!.markAsDirty();
  };

  it('stores only what was edited; an emptied field is cleared', async () => {
    type('date', { day: 5, precision: 'day' });
    type('ship', ' ');
    type('captain', ' Neu ');
    await component.save();
    expect(store).toHaveBeenCalledOnceWith({ date: { day: 5, precision: 'day' }, ship: null, captain: 'Neu' }, 'c1');
    expect(closed).toHaveBeenCalledOnceWith(true);
  });

  it('writes nothing when nothing was edited', async () => {
    await component.save();
    expect(store).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledOnceWith(false);
  });

  it('does not save an invalid date or a broken number', async () => {
    component.campaignForm.controls.date.setErrors({ invalidDate: true });
    await component.save();
    component.campaignForm.controls.date.setErrors(null);
    type('xp', 1.5);
    await component.save();
    fixture.detectChanges();
    expect(store).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.te-error').textContent).toContain('ganze Zahlen');
  });

  it('stays open when saving failed', async () => {
    store.and.resolveTo({ success: false });
    type('xp', 100);
    await component.save();
    expect(closed).not.toHaveBeenCalled();
  });
});
