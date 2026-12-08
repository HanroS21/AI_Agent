import { TestBed } from '@angular/core/testing';
import { AlertsService } from './alerts.service';
import { Calc } from './calc';
import { DataService } from './data.service';
import { trendOf } from './models';
import { createData } from './sample-data';
import { DEFAULT_SETTINGS, SETTING_GROUPS } from './settings';

describe('trendOf', () => {
  it('says which way a figure moved and whether that is good news', () => {
    const up = trendOf(82, 80, 'up');
    expect(up).toEqual({ text: '2.0 pts since last month', dir: 'up', tone: 'good' });
    expect(trendOf(82, 80, 'down')?.tone).toBe('bad');
    expect(trendOf(3.1, 3.6, 'down')).toEqual({ text: '0.5 pts since last month', dir: 'down', tone: 'good' });
  });

  it('shows no change when the difference rounds to nothing', () => {
    expect(trendOf(80.01, 80, 'up')).toEqual({ text: 'No change since last month', dir: 'flat', tone: 'neutral' });
  });

  it('can show the change as a percentage of last month', () => {
    expect(trendOf(110, 100, 'up', '%', 1, true)?.text).toBe('10.0 % since last month');
  });

  it('shows nothing when there is no figure for last month', () => {
    expect(trendOf(5, undefined, 'up')).toBeUndefined();
    expect(trendOf(5, null, 'up')).toBeUndefined();
    expect(trendOf(5, 0, 'up', '%', 1, true)).toBeUndefined();
  });
});

describe('settings', () => {
  it('every setting has a default and the defaults sit inside the allowed range', () => {
    const fields = SETTING_GROUPS.flatMap((g) => g.fields);
    expect(fields.length).toBe(Object.keys(DEFAULT_SETTINGS).length);
    fields.forEach((f) => {
      const v = (DEFAULT_SETTINGS as Record<string, number>)[f.key];
      expect(v, f.key).toBeDefined();
      expect(v).toBeGreaterThanOrEqual(f.min);
      expect(v).toBeLessThanOrEqual(f.max);
    });
  });

  it('changing a setting changes how the dashboard judges a client', () => {
    const calc = TestBed.inject(Calc);
    const data = TestBed.inject(DataService);
    const client = { id: 'NOPE', sl: 82, slTarget: 85 };
    expect(calc.lineStatus(client, 'engage').cls).toBe('warn');   // 3 points under: inside the default 5 point band
    data.d.SETTINGS = { slRiskBand: 2 };
    expect(calc.lineStatus(client, 'engage').cls).toBe('bad');    // outside a 2 point band
    data.d.SETTINGS = {};
    expect(calc.lineStatus(client, 'engage').cls).toBe('warn');   // back to the default
  });

  it('a higher renewal warning raises the alert earlier', () => {
    const calc = TestBed.inject(Calc);
    const data = TestBed.inject(DataService);
    const far = new Date();
    far.setDate(far.getDate() + 90);
    const renewal = far.toISOString().slice(0, 10);
    data.d.CLIENTS.forEach((c: any) => (c.renewal = renewal));
    expect(calc.buildAlerts().some((a) => a.area === 'Contract renewal')).toBe(false);
    data.d.SETTINGS = { renewalDays: 120 };
    expect(calc.buildAlerts().some((a) => a.area === 'Contract renewal')).toBe(true);
  });

  it('the busy-level target changes the staff required', () => {
    // the lists are rebuilt whenever the settings are saved, so the new target is read then
    const at85 = createData({}).requiredFor(40);
    expect(createData({ SETTINGS: { occupancyTarget: 60 } }).requiredFor(40)).toBeGreaterThan(at85);
  });
});

describe('last month totals', () => {
  it('weight the figures by last month\'s contacts', () => {
    const calc = TestBed.inject(Calc);
    const data = TestBed.inject(DataService);
    data.d.CLIENTS.splice(0, data.d.CLIENTS.length,
      { id: 'A', contacts: 100, contactsPrev: 100, csat: 4, csatPrev: 4, containment: 50, containmentPrev: 40, abandon: 2, abandonPrev: 4, sl: 90, slPrev: 70, slTarget: 80 },
      { id: 'B', contacts: 100, contactsPrev: 300, csat: 5, csatPrev: 5, containment: 50, containmentPrev: 60, abandon: 2, abandonPrev: 0, sl: 90, slPrev: 90, slTarget: 80 });
    const prev = calc.totalsPrev();
    expect(prev.contacts).toBe(400);
    expect(prev.csat).toBeCloseTo(4.75);          // (4*100 + 5*300) / 400
    expect(prev.containment).toBeCloseTo(55);     // (40*100 + 60*300) / 400
    expect(prev.abandon).toBeCloseTo(1);          // (4*100 + 0*300) / 400
    expect(prev.meeting).toBe(1);                 // only B met its target last month
  });
});

describe('AlertsService', () => {
  const alert = { area: 'Service level', who: 'Lumo Insurance' };

  it('names an alert from its area and who it is about', () => {
    expect(TestBed.inject(AlertsService).key(alert)).toBe('Service level|Lumo Insurance');
  });

  it('knows an alert that is handled or snoozed, and forgets a snooze that has run out', () => {
    const svc = TestBed.inject(AlertsService);
    const hour = 3600 * 1000;
    svc.states.set({
      'Service level|Lumo Insurance': { key: 'Service level|Lumo Insurance', status: 'handled', byName: 'Sam' },
      'Dial IQ|Lumo Insurance': { key: 'Dial IQ|Lumo Insurance', status: 'snoozed', until: new Date(Date.now() + hour).toISOString() },
      'Coverage|Marula Hotels': { key: 'Coverage|Marula Hotels', status: 'snoozed', until: new Date(Date.now() - hour).toISOString() },
    });
    expect(svc.stateOf(alert)?.status).toBe('handled');
    expect(svc.stateOf({ area: 'Dial IQ', who: 'Lumo Insurance' })?.status).toBe('snoozed');
    expect(svc.stateOf({ area: 'Coverage', who: 'Marula Hotels' })).toBeUndefined();   // the snooze is over
    expect(svc.stateOf({ area: 'People', who: 'Attrition' })).toBeUndefined();         // never touched
  });

  it('gives alerts about the same client and area their own keys', () => {
    const svc = TestBed.inject(AlertsService);
    expect(svc.key({ area: 'Escalation', who: 'Lumo Insurance', id: 'E-2084' })).not.toBe(svc.key({ area: 'Escalation', who: 'Lumo Insurance', id: 'E-2087' }));
    const calc = TestBed.inject(Calc);
    const keys = calc.buildAlerts().map((a) => svc.key(a));
    expect(new Set(keys).size).toBe(keys.length);   // no two alerts share a key, so handling one never hides another
  });
});
