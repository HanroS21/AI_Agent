import { TestBed } from '@angular/core/testing';
import { ExportService } from './export.service';

describe('ExportService', () => {
  let svc: ExportService;
  let root: HTMLElement;

  beforeEach(() => {
    svc = TestBed.inject(ExportService);
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => root.remove());

  it('finds nothing when the page has no tables', () => {
    root.innerHTML = '<p>No tables</p>';
    expect(svc.buildCsv(root).tables).toBe(0);
  });

  it('writes the panel title, the headings and each row', () => {
    root.innerHTML = `
      <div class="panel"><h2>All clients</h2>
        <table><thead><tr><th>Client</th><th>Sector</th></tr></thead>
        <tbody><tr><td><strong>Kopano Retail</strong></td><td>Retail</td></tr>
               <tr><td>Say "hi"</td><td>A, B</td></tr></tbody></table></div>`;
    const { csv, tables } = svc.buildCsv(root);
    expect(tables).toBe(1);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('"All clients"');
    expect(lines[1]).toBe('"Client","Sector"');
    expect(lines[2]).toBe('"Kopano Retail","Retail"');
    expect(lines[3]).toBe('"Say ""hi""","A, B"'); // quotes are doubled, commas stay inside the quotes
  });

  it('uses the name of a logo and keeps grey small text', () => {
    root.innerHTML = `
      <div class="panel"><h2>Products</h2>
        <table><thead><tr><th>Business</th><th>Status</th></tr></thead>
        <tbody><tr><td><img alt="Aheeva" src="x.png"></td><td>Healthy<div>3 of 4</div></td></tr></tbody></table></div>`;
    const csv = svc.buildCsv(root).csv;
    expect(csv).toContain('"Aheeva"');
    expect(csv).toContain('"Healthy');
  });

  it('puts a blank line between tables', () => {
    root.innerHTML = `
      <div class="panel"><h2>A</h2><table><thead><tr><th>x</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div>
      <div class="panel"><h2>B</h2><table><thead><tr><th>y</th></tr></thead><tbody><tr><td>2</td></tr></tbody></table></div>`;
    const { csv, tables } = svc.buildCsv(root);
    expect(tables).toBe(2);
    expect(csv).toContain('\r\n\r\n"B"');
  });

  it('stops a cell from running as a spreadsheet formula, but leaves negative numbers alone', () => {
    root.innerHTML = `
      <div class="panel"><h2>T</h2><table><thead><tr><th>a</th><th>b</th><th>c</th><th>d</th></tr></thead>
      <tbody><tr><td>=HYPERLINK("x")</td><td>+1+1</td><td>-0.7</td><td>-evil</td></tr></tbody></table></div>`;
    const row = svc.buildCsv(root).csv.split('\r\n')[2];
    expect(row).toBe(`"'=HYPERLINK(""x"")","'+1+1","-0.7","'-evil"`);
  });
});
