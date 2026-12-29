import { describe, expect, it } from 'vitest';
import { toScanResult } from './receipt-reader.service.js';

const base = {
  kind: 'bill' as const,
  summary: 'Dinner for four at Quán Ốc Oanh, 5% service charge included.',
  title: 'Quán Ốc Oanh',
  currency: 'VND',
  total: 1_250_000,
  date: '2026-12-20',
  items: [
    { name: 'Ốc hương', amount: 180_000 },
    { name: '  ', amount: 10_000 },
  ],
  transfer: null,
};
const TODAY = '2026-12-29';

describe('toScanResult', () => {
  it('keeps VND amounts as whole dong and drops blank lines', () => {
    const result = toScanResult(base, 'VND', TODAY);
    expect(result.amount).toBe(1_250_000);
    expect(result.items).toEqual([{ name: 'Ốc hương', amount: 180_000 }]);
    expect(result.spentOn).toBe('2026-12-20');
    expect(result.otherCurrency).toBeNull();
  });

  it('turns USD into cents', () => {
    const result = toScanResult({ ...base, currency: 'USD', total: 12.5, items: [] }, 'USD', TODAY);
    expect(result.amount).toBe(1250);
  });

  it("doesn't fill in amounts in another currency", () => {
    const result = toScanResult({ ...base, currency: 'USD', total: 40 }, 'VND', TODAY);
    expect(result.amount).toBeNull();
    expect(result.items[0]?.amount).toBeNull();
    expect(result.otherCurrency).toBe('USD');
  });

  it('assumes the group currency when the photo shows none', () => {
    expect(toScanResult({ ...base, currency: null }, 'VND', TODAY).amount).toBe(1_250_000);
  });

  it('drops future, impossible and malformed dates', () => {
    expect(toScanResult({ ...base, date: '2027-01-02' }, 'VND', TODAY).spentOn).toBeNull();
    expect(toScanResult({ ...base, date: '2026-02-30' }, 'VND', TODAY).spentOn).toBeNull();
    expect(toScanResult({ ...base, date: '20/12/2026' }, 'VND', TODAY).spentOn).toBeNull();
  });

  it('drops zero, negative and absurd totals', () => {
    expect(toScanResult({ ...base, total: 0 }, 'VND', TODAY).amount).toBeNull();
    expect(toScanResult({ ...base, total: -5 }, 'VND', TODAY).amount).toBeNull();
    expect(toScanResult({ ...base, total: 1e15 }, 'VND', TODAY).amount).toBeNull();
  });

  it('keeps transfer details only for transfers', () => {
    const transfer = {
      from: 'NGUYEN VAN A',
      to: 'TRAN THI B',
      bank: 'Vietcombank',
      reference: 'TWG123',
    };
    expect(toScanResult({ ...base, transfer }, 'VND', TODAY).transfer).toBeNull();
    expect(toScanResult({ ...base, kind: 'transfer', transfer }, 'VND', TODAY).transfer).toEqual(
      transfer,
    );
  });
});
