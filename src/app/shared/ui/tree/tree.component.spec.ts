import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { UiTreeComponent } from './tree.component';
import type { TreeNode } from './tree-node';

const n = (id: string, name: string, children: TreeNode[] = [], extra: Partial<TreeNode> = {}): TreeNode =>
  ({ id, name, link: `/quests/${id}`, children, ...extra });

@Component({
  imports: [UiTreeComponent],
  template: `<ui-tree [nodes]="nodes()" [checks]="checks()" [filter]="filter()" [currentId]="current()" [expanded]="expanded()"
    (toggleDone)="toggled.push($event)" />`,
})
class HostComponent {
  nodes = signal<TreeNode[]>([
    n('a', 'Armada der Meere', [
      n('a1', 'Die Flotte', [n('a11', 'Werft')], { progress: { done: 3, total: 4 }, meta: '3 von 4' }),
      n('a2', 'Der Hafen', [], { done: true }),
    ]),
    n('b', 'Bernstein'),
  ]);
  checks = signal(false);
  expanded = signal(false);
  filter = signal('');
  current = signal<string | undefined>(undefined);
  toggled: TreeNode[] = [];
}

describe('UiTreeComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const names = () => Array.from(el().querySelectorAll('.ui-tree__name')).map(a => a.textContent!.trim());
  const button = (label: string) => Array.from(el().querySelectorAll('button'))
    .find(b => b.textContent!.trim() === label || b.getAttribute('aria-label') === label)!;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('opens the top level and keeps deeper levels closed', () => {
    expect(names()).toEqual(['Armada der Meere', 'Der Hafen', 'Die Flotte', 'Bernstein']);
  });

  it('opens every level when asked to', () => {
    fixture.componentInstance.expanded.set(true);
    fixture.detectChanges();
    expect(names()).toContain('Werft');
    expect(button('Alle aufklappen')).toBeUndefined();
  });

  it('opens and closes a branch with its chevron', () => {
    button('Die Flotte aufklappen').click();
    fixture.detectChanges();
    expect(names()).toContain('Werft');
    button('Die Flotte zuklappen').click();
    fixture.detectChanges();
    expect(names()).not.toContain('Werft');
  });

  it('opens and closes everything', () => {
    button('Alle aufklappen').click();
    fixture.detectChanges();
    expect(names()).toContain('Werft');
    button('Alle zuklappen').click();
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere', 'Bernstein']);
  });

  it('shows a filter hit with its path opened', () => {
    fixture.componentInstance.filter.set('werft');
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere', 'Die Flotte', 'Werft']);
  });

  it('lets the chevrons fold a filtered tree', () => {
    fixture.componentInstance.filter.set('werft');
    fixture.detectChanges();
    button('Die Flotte zuklappen').click();
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere', 'Die Flotte']);
    button('Alle zuklappen').click();
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere']);
  });

  it('keeps what was opened and closed in a filtered tree when the data changes', () => {
    const host = fixture.componentInstance;
    host.filter.set('flotte');
    fixture.detectChanges();
    button('Die Flotte aufklappen').click();
    host.nodes.update(nodes => nodes.map(node => ({ ...node })));
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere', 'Die Flotte', 'Werft']);
    button('Armada der Meere zuklappen').click();
    host.nodes.update(nodes => nodes.map(node => ({ ...node })));
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere']);
  });

  it('opens the path to hits that load after the filter was set', () => {
    const host = fixture.componentInstance;
    const nodes = host.nodes();
    host.nodes.set([]);
    host.filter.set('werft');
    fixture.detectChanges();
    host.nodes.set(nodes);
    fixture.detectChanges();
    expect(names()).toContain('Werft');
  });

  it('opens only the path to a hit, not everything beneath it', () => {
    fixture.componentInstance.filter.set('flotte');
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere', 'Die Flotte']);
  });

  it('keeps the earlier expansion when the filter is cleared', () => {
    button('Die Flotte aufklappen').click();
    fixture.detectChanges();
    fixture.componentInstance.filter.set('bern');
    fixture.detectChanges();
    button('Alle zuklappen').click();
    fixture.componentInstance.filter.set('');
    fixture.detectChanges();
    expect(names()).toEqual(['Armada der Meere', 'Der Hafen', 'Die Flotte', 'Werft', 'Bernstein']);
  });

  it('keeps the chevron space on leaves, so names line up', () => {
    expect(el().querySelectorAll('.ui-tree__toggle').length).toBe(el().querySelectorAll('.ui-tree__row').length);
  });

  it('fades done rows and changes nothing else', () => {
    const row = el().querySelectorAll('.ui-tree__row')[1];
    expect(row.textContent).toContain('Der Hafen');
    expect(row.classList).toContain('ui-tree__row--done');
  });

  it('shows progress only when given', () => {
    expect(el().querySelectorAll('.ui-tree__progress').length).toBe(1);
    expect(el().textContent).toContain('3 von 4');
  });

  it('opens the path to the current entry, however deep', () => {
    fixture.componentInstance.current.set('a11');
    fixture.detectChanges();
    expect(names()).toContain('Werft');
    expect(el().querySelector('.ui-tree__row--current')!.textContent).toContain('Werft');
  });

  it('marks the current entry', () => {
    fixture.componentInstance.current.set('b');
    fixture.detectChanges();
    expect(el().querySelector('.ui-tree__row--current')!.textContent).toContain('Bernstein');
  });

  it('gives the GM a tick per row that reports a toggle', () => {
    expect(el().querySelector('[role="checkbox"]')).toBeNull();
    fixture.componentInstance.checks.set(true);
    fixture.detectChanges();
    const ticks = el().querySelectorAll<HTMLButtonElement>('[role="checkbox"]');
    expect(ticks.length).toBe(4);
    expect(ticks[1].getAttribute('aria-checked')).toBe('true');
    ticks[1].click();
    expect(fixture.componentInstance.toggled.map(t => t.id)).toEqual(['a2']);
  });

  it('puts the types at the end of the rows when asked', () => {
    expect(el().querySelector('.ui-tree--type-end')).toBeNull();
    const tree = TestBed.createComponent(UiTreeComponent);
    tree.componentRef.setInput('nodes', [n('x', 'Xeno', [], { type: 'Hauptqueste' })]);
    tree.componentRef.setInput('typeEnd', true);
    tree.detectChanges();
    expect((tree.nativeElement as HTMLElement).querySelector('ul.ui-tree')!.classList).toContain('ui-tree--type-end');
  });
});
