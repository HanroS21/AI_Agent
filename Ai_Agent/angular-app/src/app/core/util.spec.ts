import { dayText, daysTo, fmtDate, fmtH, fmtHour, fmtPct, mmss, num, tzLabel, tzOffsetMin } from './util';

describe('util', () => {
  it('formats hours with leading zeros and wraps past midnight', () => {
    expect(fmtH(8)).toBe('08:00');
    expect(fmtH(8.5)).toBe('08:30');
    expect(fmtH(-1)).toBe('23:00');
    expect(fmtH(25)).toBe('01:00');
    expect(fmtHour(7)).toBe('07:00');
  });

  it('formats minutes and seconds', () => {
    expect(mmss(125)).toBe('2:05');
    expect(mmss(59)).toBe('0:59');
  });

  it('names the days a client is open', () => {
    expect(dayText([1, 2, 3, 4, 5])).toBe('Mon to Fri');
    expect(dayText([1, 2, 3, 4, 5, 6])).toBe('Mon to Sat');
    expect(dayText([1, 2, 3, 4, 5, 6, 7])).toBe('Every day');
    expect(dayText([2, 4])).toBe('Tue, Thu');
  });

  it('labels time zones', () => {
    expect(tzLabel('Africa/Johannesburg')).toBe('SAST');
    expect(tzLabel('Africa/Nairobi')).toBe('GMT+3');
    expect(tzLabel('Asia/Singapore')).toBe('GMT+8');
    expect(tzOffsetMin('Africa/Johannesburg')).toBe(120);
  });

  it('counts days from today', () => {
    const iso = (n: number) => {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + n);
      return d.toISOString().slice(0, 10);
    };
    expect(daysTo(iso(0))).toBe(0);
    expect(daysTo(iso(10))).toBe(10);
    expect(daysTo(iso(-3))).toBe(-3);
  });

  it('keeps dates on one line with non-breaking spaces', () => {
    expect(fmtDate('2027-02-28')).not.toContain(' ');
  });

  it('formats numbers and percentages', () => {
    expect(fmtPct(65.4)).toBe('65%');
    expect(fmtPct(65.45, 1)).toBe('65.5%');
    expect(num(91900).replace(/\D/g, '')).toBe('91900');
  });
});
