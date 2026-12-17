import { ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TopBarFilterComponent } from './top-bar-filter.component';

describe('TopBarFilterComponent', () => {
  let component: TopBarFilterComponent;
  let fixture: ComponentFixture<TopBarFilterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ TopBarFilterComponent ],
      imports: [ReactiveFormsModule],
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(TopBarFilterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a text set later without emitting it', () => {
    const emitted: string[] = [];
    component.filterChanged.subscribe(text => emitted.push(text));
    component.text = 'neu';
    component.ngOnChanges({ text: { previousValue: undefined, currentValue: 'neu', firstChange: false, isFirstChange: () => false } });
    expect(component.textFilter.value).toBe('neu');
    expect(emitted).toEqual([]);
  });
});
