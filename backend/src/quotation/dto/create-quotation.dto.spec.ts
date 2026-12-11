import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  CreateQuotationDto,
  MAX_ITEMS,
  UpdateQuotationDto,
} from './create-quotation.dto.js';

/** The example body from docs/api.md. */
const valid = () => ({
  customerName: 'ABC Co., Ltd.',
  customerAddress: '123 Road, Bangkok',
  customerContact: 'abc@example.com',
  customerTaxId: '0105500000000',
  issueDate: '2026-12-11',
  validUntil: '2027-01-10',
  vatRate: '7.00',
  notes: '',
  items: [
    { description: 'Website design', quantity: '1', unitPrice: '10000.00' },
  ],
});

/** Same steps and options as the global ValidationPipe in main.ts. */
function parse(body: unknown) {
  const dto = plainToInstance(CreateQuotationDto, body);
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, errors };
}

const bad = (patch: Record<string, unknown>) =>
  parse({ ...valid(), ...patch }).errors.length;

describe('CreateQuotationDto', () => {
  it('accepts the docs/api.md example', () => {
    expect(parse(valid()).errors).toHaveLength(0);
  });

  it('accepts a body with only the required fields', () => {
    const { errors } = parse({
      customerName: 'ABC',
      validUntil: '2027-01-10',
      vatRate: '0',
      items: [{ description: 'x', quantity: '1', unitPrice: '0' }],
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts null and empty optional text', () => {
    expect(
      bad({
        customerAddress: null,
        customerContact: '',
        customerTaxId: null,
        notes: null,
      }),
    ).toBe(0);
  });

  it('trims text and rejects a blank required field', () => {
    expect(
      parse({ ...valid(), customerName: '  ABC  ' }).dto.customerName,
    ).toBe('ABC');
    expect(bad({ customerName: '   ' })).toBeGreaterThan(0);
  });

  it('caps text length', () => {
    expect(bad({ customerName: 'x'.repeat(200) })).toBe(0);
    expect(bad({ customerName: 'x'.repeat(201) })).toBeGreaterThan(0);
    expect(bad({ customerTaxId: 'x'.repeat(31) })).toBeGreaterThan(0);
    expect(bad({ notes: 'x'.repeat(2001) })).toBeGreaterThan(0);
  });

  it('needs a real validUntil and, when given, a real issueDate', () => {
    const { validUntil: _omitted, ...withoutValidUntil } = valid();
    expect(parse(withoutValidUntil).errors.length).toBeGreaterThan(0);
    expect(bad({ validUntil: '2026-02-30' })).toBeGreaterThan(0);
    expect(bad({ issueDate: '11/12/2026' })).toBeGreaterThan(0);
    const { issueDate: _skipped, ...withoutIssue } = valid();
    expect(parse(withoutIssue).errors).toHaveLength(0);
  });

  it('limits vatRate to 0-100 with at most 2 decimals, as a string', () => {
    expect(bad({ vatRate: '100' })).toBe(0);
    expect(bad({ vatRate: '100.01' })).toBeGreaterThan(0);
    expect(bad({ vatRate: '7.005' })).toBeGreaterThan(0);
    expect(bad({ vatRate: '-1' })).toBeGreaterThan(0);
    expect(bad({ vatRate: 7 })).toBeGreaterThan(0);
  });

  it('needs between 1 and 100 lines', () => {
    const line = { description: 'x', quantity: '1', unitPrice: '1' };
    expect(bad({ items: [] })).toBeGreaterThan(0);
    expect(bad({ items: undefined })).toBeGreaterThan(0);
    expect(bad({ items: Array(MAX_ITEMS).fill(line) })).toBe(0);
    expect(bad({ items: Array(MAX_ITEMS + 1).fill(line) })).toBeGreaterThan(0);
  });

  it('checks every line: description, quantity > 0, price >= 0, 2 decimals, strings only', () => {
    const line = (patch: Record<string, unknown>) => ({
      description: 'x',
      quantity: '1',
      unitPrice: '1',
      ...patch,
    });
    expect(bad({ items: [line({ description: '' })] })).toBeGreaterThan(0);
    expect(bad({ items: [line({ quantity: '0' })] })).toBeGreaterThan(0);
    expect(bad({ items: [line({ quantity: '1.005' })] })).toBeGreaterThan(0);
    expect(bad({ items: [line({ quantity: 1 })] })).toBeGreaterThan(0);
    expect(bad({ items: [line({ unitPrice: '-0.01' })] })).toBeGreaterThan(0);
    expect(
      bad({ items: [line({ unitPrice: '10000000000' })] }),
    ).toBeGreaterThan(0);
    expect(bad({ items: [line({ unitPrice: '0' })] })).toBe(0);
    expect(
      bad({ items: [valid().items[0], line({ quantity: 'abc' })] }),
    ).toBeGreaterThan(0);
  });

  it('rejects fields the client must never send (totals, number, status, invoice fields)', () => {
    for (const extra of [
      { subtotal: '1.00' },
      { vatAmount: '1.00' },
      { total: '1.00' },
      { number: 'Q-1' },
      { status: 'APPROVED' },
      { dueDate: '2027-01-10' },
      { paymentTerms: 'Within 30 days' },
      { createdById: 'x' },
    ]) {
      expect(bad(extra)).toBeGreaterThan(0);
    }
  });

  it('rejects unknown fields inside a line too', () => {
    expect(
      bad({
        items: [
          {
            description: 'x',
            quantity: '1',
            unitPrice: '1',
            lineTotal: '1.00',
          },
        ],
      }),
    ).toBeGreaterThan(0);
  });
});

describe('UpdateQuotationDto', () => {
  it('has the same rules as create', () => {
    const errors = (body: unknown) =>
      validateSync(plainToInstance(UpdateQuotationDto, body), {
        whitelist: true,
        forbidNonWhitelisted: true,
      }).length;
    expect(errors(valid())).toBe(0);
    expect(errors({ ...valid(), total: '1.00' })).toBeGreaterThan(0);
    expect(errors({ ...valid(), items: [] })).toBeGreaterThan(0);
  });
});
