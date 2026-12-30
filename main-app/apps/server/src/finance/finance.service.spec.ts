import { describe, expect, it } from 'vitest';
import { monthStart } from './finance.service.js';

describe('monthStart', () => {
  it('gives the first day of the month', () => {
    expect(monthStart('2026-12')).toBe('2026-12-01');
  });

  it('moves across year ends both ways', () => {
    expect(monthStart('2026-12', 1)).toBe('2027-01-01');
    expect(monthStart('2026-03', -5)).toBe('2025-10-01');
  });
});
