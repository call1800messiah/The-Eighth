import { UntypedFormArray, UntypedFormGroup } from '@angular/forms';

import { dsa4 } from '../../../../libs/stat-blocks/testing/dsa4';
import { addGroupItem, buildStatsForm, formToStats } from './stat-form';

const feats = [{ id: 'r-wucht', name: 'Wuchtschlag' }];

const ork = {
  ini: '10+1W6',
  lep: 30,
  aup: 30,
  rs: 2,
  mr: 1,
  gs: '7',
  attacks: [{ id: 'a1', name: 'Säbel', kind: 'nah', at: 12, pa: 8, tp: '1W6+3' }],
  feats: [{ ruleId: 'r-wucht', name: 'Wuchtschlag' }, { name: 'Niederwerfen' }],
  skills: ['Feuer', 'Eis'],
  special: 'Greift in Rudeln an.',
  source: 'ZBA 120',
};

describe('enemies stat form', () => {
  it('round-trips a stat block', () => {
    const form = buildStatsForm(dsa4, ork);
    expect(formToStats(dsa4, form.getRawValue(), ork, { feats })).toEqual(ork);
  });

  it('shows tags and rule references as comma-separated text', () => {
    const form = buildStatsForm(dsa4, ork);
    expect(form.get('skills').value).toBe('Feuer, Eis');
    expect(form.get('feats').value).toBe('Wuchtschlag, Niederwerfen');
  });

  it('drops empty values instead of storing blanks', () => {
    const form = buildStatsForm(dsa4, ork);
    form.patchValue({ special: '', skills: ' , ', rs: null });
    const stats = formToStats(dsa4, form.getRawValue(), ork, { feats });
    expect('special' in stats).toBeFalse();
    expect('skills' in stats).toBeFalse();
    expect('rs' in stats).toBeFalse();
  });

  it('links typed rule names to rules of the category, ignoring case', () => {
    const form = buildStatsForm(dsa4, {});
    form.patchValue({ feats: 'wuchtschlag, Finte' });
    expect(formToStats(dsa4, form.getRawValue(), {}, { feats })['feats'])
      .toEqual([{ ruleId: 'r-wucht', name: 'Wuchtschlag' }, { name: 'Finte' }]);
  });

  it('keeps keys the schema does not know', () => {
    const form = buildStatsForm(dsa4, { ...ork, gw: 14 });
    expect(formToStats(dsa4, form.getRawValue(), { ...ork, gw: 14 }, { feats })['gw']).toBe(14);
  });

  it('keeps rule links on save when the rules have not loaded', () => {
    const form = buildStatsForm(dsa4, ork);
    expect(formToStats(dsa4, form.getRawValue(), ork, {})['feats']).toEqual(ork.feats);
  });

  it('keeps a rule link whose rule was renamed since', () => {
    const form = buildStatsForm(dsa4, ork);
    const renamed = [{ id: 'r-wucht', name: 'Wuchtiger Schlag' }];
    expect(formToStats(dsa4, form.getRawValue(), ork, { feats: renamed })['feats']).toEqual(ork.feats);
  });

  it('does not split a known rule name at its comma', () => {
    const stats = { feats: [{ ruleId: 'r-k', name: 'Kampf im Wasser, Unterwasser' }, { name: 'Finte' }] };
    const form = buildStatsForm(dsa4, stats);
    expect(formToStats(dsa4, form.getRawValue(), stats, {})['feats']).toEqual(stats.feats);
  });

  it('keeps unknown keys inside an attack', () => {
    const stats = { attacks: [{ id: 'a1', name: 'Bogen', reichweite: '10/20/40' }] };
    const form = buildStatsForm(dsa4, stats);
    form.get('attacks.0.name').setValue('Langbogen');
    expect(formToStats(dsa4, form.getRawValue(), stats, {})['attacks'])
      .toEqual([{ id: 'a1', name: 'Langbogen', reichweite: '10/20/40' }]);
  });

  it('requires no field, but marks bad dice as invalid', () => {
    const form = buildStatsForm(dsa4, {});
    expect(form.valid).toBeTrue();
    form.patchValue({ ini: '4/5/20' });
    expect(form.get('ini').hasError('dice')).toBeTrue();
    form.patchValue({ ini: '16+1W6' });
    expect(form.get('ini').valid).toBeTrue();
  });

  it('adds attacks with a fresh id', () => {
    const form = buildStatsForm(dsa4, ork);
    const attacks = form.get('attacks') as UntypedFormArray;
    addGroupItem(dsa4.fields.find((f) => f.key === 'attacks'), attacks);
    expect(attacks.length).toBe(2);
    const added = attacks.at(1) as UntypedFormGroup;
    expect(added.get('id').value).toMatch(/^[\w-]{10}$/);
    expect(added.get('id').value).not.toBe('a1');
  });

  it('turns number input text into numbers', () => {
    const form = buildStatsForm(dsa4, {});
    form.patchValue({ lep: '42' });
    expect(formToStats(dsa4, form.getRawValue(), {}, {})['lep']).toBe(42);
  });
});
