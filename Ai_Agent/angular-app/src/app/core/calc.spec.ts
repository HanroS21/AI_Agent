import { TestBed } from '@angular/core/testing';
import { Calc, worst } from './calc';
import { DataService } from './data.service';
import { WfmService } from './wfm.service';

const iso = (n: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

describe('Calc', () => {
  let calc: Calc;
  let data: DataService;

  beforeEach(() => {
    calc = TestBed.inject(Calc);
    data = TestBed.inject(DataService);
  });

  describe('service line status', () => {
    it('engage: healthy at target, at risk within 5 points, otherwise action needed', () => {
      expect(calc.lineStatus({ id: 'X', sl: 90, slTarget: 85 }, 'engage').cls).toBe('ok');
      expect(calc.lineStatus({ id: 'X', sl: 85, slTarget: 85 }, 'engage').cls).toBe('ok');
      expect(calc.lineStatus({ id: 'X', sl: 82, slTarget: 85 }, 'engage').cls).toBe('warn');
      expect(calc.lineStatus({ id: 'X', sl: 79, slTarget: 85 }, 'engage').cls).toBe('bad');
    });

    it('returns not used for a service the client does not buy', () => {
      expect(calc.lineStatus({ id: 'NOPE' }, 'communicate').used).toBe(false);
    });

    it('communicate: call quality of 4.0 is healthy, below 3.6 is bad', () => {
      data.d.SERVICE_USAGE['T1'] = { communicate: { seats: 10, minutes: 1, mos: 4.0 }, optimize: { recorded: 98 }, connect: { peak: 50, channels: 100, asr: 70 } };
      expect(calc.lineStatus({ id: 'T1' }, 'communicate').cls).toBe('ok');
      data.d.SERVICE_USAGE['T1'].communicate.mos = 3.8;
      expect(calc.lineStatus({ id: 'T1' }, 'communicate').cls).toBe('warn');
      data.d.SERVICE_USAGE['T1'].communicate.mos = 3.5;
      expect(calc.lineStatus({ id: 'T1' }, 'communicate').cls).toBe('bad');
    });

    it('optimize: recording of 98% is healthy, below 95% is bad', () => {
      data.d.SERVICE_USAGE['T2'] = { optimize: { recorded: 98 } };
      expect(calc.lineStatus({ id: 'T2' }, 'optimize').cls).toBe('ok');
      data.d.SERVICE_USAGE['T2'].optimize.recorded = 96;
      expect(calc.lineStatus({ id: 'T2' }, 'optimize').cls).toBe('warn');
      data.d.SERVICE_USAGE['T2'].optimize.recorded = 90;
      expect(calc.lineStatus({ id: 'T2' }, 'optimize').cls).toBe('bad');
    });

    it('connect: over 90% of channels is bad, 80% or a low answer rate is at risk', () => {
      const set = (peak: number, asr: number) => (data.d.SERVICE_USAGE['T3'] = { connect: { peak, channels: 100, asr } });
      set(50, 70);
      expect(calc.lineStatus({ id: 'T3' }, 'connect').cls).toBe('ok');
      set(85, 70);
      expect(calc.lineStatus({ id: 'T3' }, 'connect').cls).toBe('warn');
      set(50, 50);
      expect(calc.lineStatus({ id: 'T3' }, 'connect').cls).toBe('warn');
      set(95, 70);
      expect(calc.lineStatus({ id: 'T3' }, 'connect').cls).toBe('bad');
    });

    it('worst() picks the most serious result', () => {
      expect(worst(['ok', 'warn', 'ok'])).toBe('warn');
      expect(worst(['ok', 'bad', 'warn'])).toBe('bad');
      expect(worst([])).toBe('ok');
    });

    it('a client overall status is the worst of its lines', () => {
      const c = { id: 'NOPE', sl: 70, slTarget: 85 };
      expect(calc.clientOverall(c).cls).toBe('bad');
    });
  });

  describe('Aheeva 10 upgrades', () => {
    it('live clients are done', () => {
      data.d.UPGRADES['U1'] = { state: 'live', since: iso(-30) };
      const s = calc.upgradeStatus('U1');
      expect(s.progress).toBe(100);
      expect(s.risk).toBeUndefined();
    });

    it('an upgrade under 80% with 30 days or less to go is at risk', () => {
      data.d.UPGRADES['U2'] = { state: 'upgrading', progress: 60, target: iso(20) };
      expect(calc.upgradeStatus('U2').risk).toBe(true);
      data.d.UPGRADES['U2'] = { state: 'upgrading', progress: 85, target: iso(20) };
      expect(calc.upgradeStatus('U2').risk).toBe(false);
      data.d.UPGRADES['U2'] = { state: 'upgrading', progress: 60, target: iso(90) };
      expect(calc.upgradeStatus('U2').risk).toBe(false);
    });

    it('a planned upgrade has no progress', () => {
      data.d.UPGRADES['U3'] = { state: 'planned', target: iso(100) };
      expect(calc.upgradeStatus('U3').progress).toBe(0);
    });
  });

  describe('Exodus AI models', () => {
    it('are due when the score drops 3 points or more, or after 60 days', () => {
      expect(calc.modelDue({ change: -3, retrained: iso(-10) })).toBe(true);
      expect(calc.modelDue({ change: 2, retrained: iso(-61) })).toBe(true);
      expect(calc.modelDue({ change: 2, retrained: iso(-10) })).toBe(false);
    });
  });

  describe('shift coverage', () => {
    const jhb = (hours: [number, number]) => ({ tz: 'Africa/Johannesburg', hours });

    it('is fully covered when the open hours sit inside the staffed hours', () => {
      const c = calc.coverage(jhb([9, 17]));
      expect(c.cls).toBe('ok');
      expect(c.gap).toBe(0);
    });

    it('counts hours outside the staffed shift as a gap', () => {
      const c = calc.coverage(jhb([6, 20]));
      expect(c.cls).toBe('warn');
      expect(c.gap).toBe(2);
    });

    it('is not covered when no team is staffed in that window', () => {
      expect(calc.coverage(jhb([0, 6])).cls).toBe('bad');
    });

    it('moves a client in another time zone into SAST first', () => {
      // Singapore is 6 hours ahead of Johannesburg, so 09:00 to 21:00 there is 03:00 to 15:00 in SAST.
      const c = calc.coverage({ tz: 'Asia/Singapore', hours: [9, 21] });
      expect(c.s).toBe(3);
      expect(c.e).toBe(15);
      expect(c.overlap).toBe(7);
    });

    it('adds a second team and counts overlapping teams only once', () => {
      data.d.SHIFT_TEAMS = [
        { name: 'Johannesburg', tz: 'Africa/Johannesburg', hours: [8, 20] },
        { name: 'Johannesburg late', tz: 'Africa/Johannesburg', hours: [18, 22] },
      ];
      const c = calc.coverage(jhb([6, 22]));
      expect(c.overlap).toBe(14); // 08:00 to 22:00, the 18:00 to 20:00 overlap is not counted twice
      expect(c.gap).toBe(2);
      expect(calc.teamsText()).toBe('Johannesburg 08:00 to 20:00, Johannesburg late 18:00 to 22:00');
    });
  });

  describe('alerts', () => {
    it('puts urgent items before the rest', () => {
      const alerts = calc.buildAlerts();
      expect(alerts.length).toBeGreaterThan(0);
      const firstWarn = alerts.findIndex((a) => a.sev !== 'bad');
      if (firstWarn >= 0) expect(alerts.slice(firstWarn).every((a) => a.sev !== 'bad')).toBe(true);
    });

    it('raises a service level alert for a client under target', () => {
      data.d.CLIENTS.push({ id: 'ALR', name: 'Alert Test', sl: 70, slTarget: 85, breaches: 3, abandon: 1, renewal: iso(300), containment: 50, contacts: 10, aiContacts: 5, humanContacts: 5, csat: 4 });
      data.d.DEPLOYMENTS['ALR'] = { support: 'Managed', supportEnds: iso(300), modules: [], links: [], hosting: 'Cloud' };
      data.d.UPGRADES['ALR'] = { state: 'live', since: iso(-100) };
      data.d.LOCATIONS['ALR'] = { country: 'South Africa', region: 'Africa', city: 'Johannesburg', tz: 'Africa/Johannesburg', hours: [9, 17], days: [1, 2, 3, 4, 5] };
      const a = calc.buildAlerts().find((x) => x.area === 'Service level' && x.who === 'Alert Test');
      expect(a?.sev).toBe('bad'); // 15 points under target
      expect(a?.text).toContain('70% this month against a 85% target');
    });

    it('raises a staffing alert when logged in falls below required', () => {
      const wfm = TestBed.inject(WfmService);
      wfm.intervals.set([
        { time: '08:00', forecast: 30, required: 5, scheduled: 5, actual: 28, loggedIn: 4 },
        { time: '08:15', forecast: 30, required: 5, scheduled: 5, actual: 28, loggedIn: 5 },
      ]);
      const a = calc.buildAlerts().find((x) => x.area === 'Staffing');
      expect(a?.text).toContain('1 past interval was short-staffed');
    });
  });

  describe('totals', () => {
    it('adds up client contacts and weights the averages by contacts', () => {
      const t = calc.totals();
      const sum = data.d.CLIENTS.reduce((s: number, c: any) => s + c.contacts, 0);
      expect(t.contacts).toBe(sum);
      expect(t.ai + t.human).toBe(t.contacts);
      expect(t.csat).toBeGreaterThan(1);
      expect(t.csat).toBeLessThanOrEqual(5);
    });
  });
});

describe('built-in sample intervals', () => {
  it('has 48 fifteen-minute intervals from 08:00 to 19:45', () => {
    const rows = TestBed.inject(DataService).d.buildIntervals();
    expect(rows.length).toBe(48);
    expect(rows[0].time).toBe('08:00');
    expect(rows[47].time).toBe('19:45');
  });
});
