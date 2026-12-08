import { Injectable } from '@angular/core';

// Saves the tables on the page you are looking at as one CSV file that opens in Excel.
@Injectable({ providedIn: 'root' })
export class ExportService {
  // Reads the text of a cell without relying on how the page is styled. A logo counts as its name, and separate lines are joined with a dot.
  private cellText(cell: HTMLElement): string {
    const walk = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
      if (!(node instanceof HTMLElement)) return '';
      if (node.tagName === 'IMG') return ' ' + ((node as HTMLImageElement).alt || '') + ' ';
      const inner = [...node.childNodes].map(walk).join('');
      return ['DIV', 'P', 'LI', 'BR'].includes(node.tagName) ? '\u0001' + inner + '\u0001' : inner;
    };
    return walk(cell)
      .replace(/\s+/g, ' ')
      .split('\u0001')
      .map((p) => p.trim())
      .filter(Boolean)
      .join(' · ');
  }

  private quote(s: string): string {
    // A cell starting with = + @ (or a dash that is not a number) could be run as a formula by Excel, so it gets a leading apostrophe.
    const safe = /^[=+@]/.test(s) || /^-(?![\d.])/.test(s) ? "'" + s : s;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  /** Builds the CSV text for every table inside `root`. Returns the text and how many tables it found. */
  buildCsv(root: ParentNode): { csv: string; tables: number } {
    const blocks: string[] = [];
    root.querySelectorAll<HTMLTableElement>('table').forEach((t) => {
      const title = t.closest('.panel')?.querySelector('h2')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      const lines: string[] = [];
      if (title) lines.push(this.quote(title));
      lines.push([...t.querySelectorAll<HTMLElement>('thead th')].map((h) => this.quote((h.textContent ?? '').replace(/\s+/g, ' ').trim())).join(',')); // textContent, so capitals from the page style do not carry over
      t.querySelectorAll('tbody tr').forEach((tr) => {
        lines.push([...tr.querySelectorAll<HTMLElement>('td')].map((c) => this.quote(this.cellText(c))).join(','));
      });
      blocks.push(lines.join('\r\n'));
    });
    return { csv: blocks.join('\r\n\r\n'), tables: blocks.length };
  }

  /** Downloads the tables in `root`. Returns how many tables were saved (0 means nothing to save). */
  downloadCsv(root: ParentNode, name: string): number {
    const { csv, tables } = this.buildCsv(root);
    if (!tables) return 0;
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `exahtech-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return tables;
  }
}
