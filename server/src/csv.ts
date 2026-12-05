// Minimal RFC 4180 CSV writer for the bookkeeping exports.

import type { Response } from 'express';
import { HttpError } from './validation.js';

export type CsvValue = string | number | null | undefined;

/**
 * Escape a single cell. Strings that a spreadsheet would treat as a formula
 * (leading = + - @, or tab / CR) are prefixed with a single quote to block
 * CSV formula injection. Numbers we format ourselves are left untouched.
 */
export function csvCell(value: CsvValue): string {
  if (value == null) return '';
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(header: string[], rows: CsvValue[][]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(','));
  return lines.join('\r\n') + '\r\n';
}

/** Send a CSV attachment. The BOM makes Excel read the file as UTF-8. */
export function sendCsv(res: Response, filename: string, csv: string) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send('﻿' + csv);
}

/**
 * Formatters for a viewer's IANA time zone (sent by the browser as `tz`), so
 * dates in the export match what the UI shows. Falls back to server-local.
 */
export function zonedFormatters(tz: unknown) {
  let timeZone: string | undefined;
  if (typeof tz === 'string' && tz) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      timeZone = tz;
    } catch {
      throw new HttpError(400, 'tz: unknown time zone');
    }
  }
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return {
    /** YYYY-MM-DD */
    date: (d: Date | string) => dateFmt.format(new Date(d)),
    /** HH:MM (24h) */
    time: (d: Date | string) => timeFmt.format(new Date(d)),
  };
}

export const csvMoney = (n: number | null | undefined) =>
  n == null ? '' : Number(n).toFixed(2);
