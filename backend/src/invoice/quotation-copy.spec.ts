import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { copyFromQuotation, type QuotationForCopy } from './quotation-copy.js';

const dec = (value: string) => new Prisma.Decimal(value);

/** 4000.00 + 6000.00 = 10000.00, 7% VAT. */
const quotation = (
  patch: Partial<QuotationForCopy> = {},
): QuotationForCopy => ({
  number: 'Q-20261210-0001',
  vatRate: dec('7'),
  subtotal: dec('10000'),
  vatAmount: dec('700'),
  total: dec('10700'),
  items: [
    {
      lineNo: 1,
      description: 'Website design',
      quantity: dec('1'),
      unitPrice: dec('4000'),
      lineTotal: dec('4000'),
    },
    {
      lineNo: 2,
      description: 'Hosting',
      quantity: dec('12'),
      unitPrice: dec('500'),
      lineTotal: dec('6000'),
    },
  ],
  ...patch,
});

const amounts = (copy: ReturnType<typeof copyFromQuotation>) => ({
  subtotal: copy.subtotal.toFixed(2),
  vatRate: copy.vatRate.toFixed(2),
  vatAmount: copy.vatAmount.toFixed(2),
  total: copy.total.toFixed(2),
});

describe('copyFromQuotation, whole quotation', () => {
  it('copies every line and the stored amounts when no percent is given', () => {
    const copy = copyFromQuotation(quotation());
    expect(
      copy.lines.map((l) => [
        l.lineNo,
        l.description,
        l.quantity.toFixed(2),
        l.unitPrice.toFixed(2),
        l.lineTotal.toFixed(2),
      ]),
    ).toEqual([
      [1, 'Website design', '1.00', '4000.00', '4000.00'],
      [2, 'Hosting', '12.00', '500.00', '6000.00'],
    ]);
    expect(amounts(copy)).toEqual({
      subtotal: '10000.00',
      vatRate: '7.00',
      vatAmount: '700.00',
      total: '10700.00',
    });
    expect(copy.percent).toBe('100.00');
  });

  it('takes the stored amounts as they are and does not recalculate them', () => {
    const copy = copyFromQuotation(
      quotation({ vatAmount: dec('699.99'), total: dec('10699.99') }),
    );
    expect(copy.vatAmount.toFixed(2)).toBe('699.99');
    expect(copy.total.toFixed(2)).toBe('10699.99');
  });

  it('treats omitted, null, "100" and "100.00" the same', () => {
    const expected = amounts(copyFromQuotation(quotation()));
    for (const percent of [undefined, null, '100', '100.00']) {
      const copy = copyFromQuotation(quotation(), percent);
      expect(amounts(copy)).toEqual(expected);
      expect(copy.lines).toHaveLength(2);
    }
  });

  it('keeps the lines in line-number order', () => {
    const q = quotation();
    const copy = copyFromQuotation(
      quotation({ items: [...q.items].reverse() }),
    );
    expect(copy.lines.map((l) => l.lineNo)).toEqual([1, 2]);
  });
});

describe('copyFromQuotation, part of the quotation', () => {
  it('makes one summary line at that share of the subtotal', () => {
    const copy = copyFromQuotation(quotation(), '40');
    expect(copy.percent).toBe('40.00');
    expect(copy.lines).toHaveLength(1);
    expect(copy.lines[0]).toMatchObject({
      lineNo: 1,
      description: '40.00% of quotation Q-20261210-0001',
    });
    expect(copy.lines[0].quantity.toFixed(2)).toBe('1.00');
    expect(copy.lines[0].unitPrice.toFixed(2)).toBe('4000.00');
    expect(copy.lines[0].lineTotal.toFixed(2)).toBe('4000.00');
  });

  it('calculates VAT on the part, with the quotation rate', () => {
    expect(amounts(copyFromQuotation(quotation(), '40'))).toEqual({
      subtotal: '4000.00',
      vatRate: '7.00',
      vatAmount: '280.00',
      total: '4280.00',
    });
    expect(
      amounts(copyFromQuotation(quotation({ vatRate: dec('0') }), '40')),
    ).toMatchObject({ vatAmount: '0.00', total: '4000.00' });
  });

  it('rounds the price half up to 2 places', () => {
    const copy = copyFromQuotation(quotation({ subtotal: dec('0.05') }), '10');
    expect(copy.lines[0].unitPrice.toFixed(2)).toBe('0.01');
  });

  it('treats 99.99 as a part, not as the whole', () => {
    const copy = copyFromQuotation(quotation(), '99.99');
    expect(copy.lines).toHaveLength(1);
    expect(copy.subtotal.toFixed(2)).toBe('9999.00');
  });

  it('answers 400 when the share rounds to 0.00', () => {
    expect(() =>
      copyFromQuotation(quotation({ subtotal: dec('10') }), '0.01'),
    ).toThrow(BadRequestException);
    expect(() =>
      copyFromQuotation(quotation({ subtotal: dec('10') }), '0.01'),
    ).toThrow('rounds to 0.00');
  });
});

describe('copyFromQuotation, bad percent', () => {
  it.each(['0', '-5', '100.01', '1000'])('rejects %s', (percent) => {
    expect(() => copyFromQuotation(quotation(), percent)).toThrow(
      BadRequestException,
    );
  });
});
