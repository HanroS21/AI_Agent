// Shapes shared by the pages. The raw data lists themselves come from sample-data.ts or MongoDB.

export interface Tag { text: string; line?: string }

// One table cell. A plain string is just text. An object can combine a bold name, a pill, small grey text, tags or a logo.
export interface CellObj {
  text?: string;
  strong?: boolean;
  sub?: string;          // small grey line under the text
  muted?: string;        // small grey text after the text
  pill?: [string, string]; // [class, label]
  tags?: Tag[];
  slim?: boolean;        // narrower tag column
  logo?: string;         // company logo
  td?: string;           // class for the cell
  href?: string;         // makes the text a link, for example #/clients/KOP
}
export type Cell = string | CellObj;

export interface TableData { heads: string[]; rows: Cell[][]; extra?: string }

export interface RankItem { name: string; sub?: string; w: number; color: string; val: string; valSub?: string; dot?: string }

export interface Trend { text: string; dir: 'up' | 'down' | 'flat'; tone: 'good' | 'bad' | 'neutral' }
export interface KpiItem { label: string; value: string | number; unit?: string; note?: string; alert?: boolean; trend?: Trend }

export interface AlertItem { sev: string; area: string; who: string; text: string; id?: string }

export const strong = (text: string, sub?: string): CellObj => ({ text, strong: true, sub });
export const pill = (cls: string, text: string): CellObj => ({ pill: [cls, text] });
export const kpi = (label: string, value: string | number, unit = '', note = '', alert = false, trend?: Trend): KpiItem => ({ label, value, unit, note, alert, trend });

/**
 * How a figure moved since last month. `better` says which direction is good news (for example fewer abandoned contacts is "down").
 * With `relative`, the change is shown as a percentage of last month instead of in points.
 */
export function trendOf(now: number, prev: number | undefined | null, better: 'up' | 'down', unit = 'pts', digits = 1, relative = false): Trend | undefined {
  if (prev === undefined || prev === null || !Number.isFinite(prev) || (relative && prev === 0)) return undefined;
  const delta = relative ? ((now - prev) / prev) * 100 : now - prev;
  const shown = Math.abs(delta).toFixed(digits);
  if (Number(shown) === 0) return { text: 'No change since last month', dir: 'flat', tone: 'neutral' };
  const dir = delta > 0 ? 'up' : 'down';
  return { text: `${shown}${unit ? ' ' + unit : ''} since last month`, dir, tone: dir === better ? 'good' : 'bad' };
}
