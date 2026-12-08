import { TestBed } from '@angular/core/testing';
import { WfmService } from './wfm.service';

describe('WfmService CSV import', () => {
  let wfm: WfmService;
  beforeEach(() => (wfm = TestBed.inject(WfmService)));

  const header = 'time,forecast,actual,required,scheduled,loggedin';

  it('reads a good file', () => {
    const rows = wfm.parseCsv(`${header}\n08:00,30,28,4,4,4\n08:15,34,,5,5,\n`);
    expect(rows.length).toBe(2);
    expect(rows[0]).toEqual({ time: '08:00', forecast: 30, actual: 28, required: 4, scheduled: 4, loggedIn: 4 });
    expect(rows[1].actual).toBeNull(); // blank cells mean "not happened yet"
    expect(rows[1].loggedIn).toBeNull();
  });

  it('ignores the hidden marker Excel adds and Windows line endings', () => {
    const rows = wfm.parseCsv(`﻿${header}\r\n08:00,30,28,4,4,4\r\n`);
    expect(rows.length).toBe(1);
    expect(rows[0].time).toBe('08:00');
  });

  it('works without the optional actual and loggedin columns', () => {
    const rows = wfm.parseCsv('time,forecast,required,scheduled\n08:00,30,4,4');
    expect(rows[0].actual).toBeNull();
    expect(rows[0].loggedIn).toBeNull();
  });

  it('names the missing columns', () => {
    expect(() => wfm.parseCsv('time,forecast\n08:00,3')).toThrow('Missing columns: required, scheduled.');
  });

  it('points at a bad number', () => {
    expect(() => wfm.parseCsv(`${header}\n08:00,abc,28,4,4,4`)).toThrow('Line 2: "abc" is not a number.');
  });

  it('points at a bad time', () => {
    expect(() => wfm.parseCsv(`${header}\n8:00,30,28,4,4,4`)).toThrow('Line 2: time must look like 08:15.');
  });

  it('needs at least one row', () => {
    expect(() => wfm.parseCsv(header)).toThrow('header row and at least one interval');
    expect(() => wfm.parseCsv('')).toThrow();
  });

  it('shifts Johannesburg times into another zone', () => {
    expect(wfm.shiftTime('08:00')).toBe('08:00');
    wfm.viewTz.set('Europe/London');
    const delta = wfm.shiftTime('08:00');
    expect(['06:00', '07:00']).toContain(delta); // 2 hours behind, or 1 in British summer time
    wfm.viewTz.set('Asia/Singapore');
    expect(wfm.shiftTime('08:00')).toBe('14:00');
    expect(wfm.shiftTime('20:00')).toBe('02:00'); // wraps past midnight
  });
});
