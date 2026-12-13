import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateCompanySettingsDto } from './update-company-settings.dto.js';

/** Same steps and options as the global ValidationPipe in main.ts. */
function parse(body: unknown) {
  const dto = plainToInstance(UpdateCompanySettingsDto, body);
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, errors };
}

const bad = (body: Record<string, unknown>) => parse(body).errors.length;

describe('UpdateCompanySettingsDto', () => {
  it('accepts an empty body (nothing to change)', () => {
    expect(parse({}).errors).toHaveLength(0);
  });

  it('accepts every field', () => {
    expect(
      parse({
        companyName: 'ABC Co., Ltd.',
        address: '123 Road, Bangkok',
        phone: '02-123-4567',
        email: 'hello@abc.example',
        taxId: '0105500000000',
        headerText: 'Thank you',
        footerText: null,
        bankName: 'Example Bank',
        bankAccountName: 'ABC Co., Ltd.',
        bankAccountNo: '123-4-56789-0',
        swiftCode: 'EXAMTHBK',
        financeEmail: 'finance@abc.example',
        defaultVatRate: '7.00',
        defaultQuoteValidDays: 30,
      }).errors,
    ).toHaveLength(0);
  });

  it('trims text', () => {
    expect(parse({ companyName: '  ABC  ' }).dto.companyName).toBe('ABC');
  });

  it('rejects logoUrl: only POST /settings/company/logo sets it', () => {
    expect(bad({ logoUrl: 'https://evil.example/x.png' })).toBeGreaterThan(0);
  });

  it('rejects unknown fields', () => {
    expect(bad({ id: 2 })).toBeGreaterThan(0);
  });

  it('allows "" for required text (the seed starts empty) but not null', () => {
    expect(bad({ companyName: '', address: '', bankName: '' })).toBe(0);
    expect(bad({ companyName: null })).toBeGreaterThan(0);
    expect(bad({ taxId: null })).toBeGreaterThan(0);
  });

  it('allows null and "" for headerText and footerText', () => {
    expect(bad({ headerText: null, footerText: '' })).toBe(0);
  });

  it('rejects text that is too long', () => {
    expect(bad({ companyName: 'x'.repeat(201) })).toBeGreaterThan(0);
    expect(bad({ swiftCode: 'x'.repeat(21) })).toBeGreaterThan(0);
  });

  it('checks e-mail addresses but allows ""', () => {
    expect(bad({ email: '', financeEmail: '' })).toBe(0);
    expect(bad({ email: 'not-an-email' })).toBeGreaterThan(0);
    expect(bad({ financeEmail: 'a@b' })).toBeGreaterThan(0);
    expect(bad({ email: null })).toBeGreaterThan(0);
  });

  it.each(['0', '7', '7.5', '7.00', '100', '100.00'])('accepts defaultVatRate %s', (v) => {
    expect(bad({ defaultVatRate: v })).toBe(0);
  });

  it.each(['100.01', '101', 'abc', '-1', '7.123', ''])('rejects defaultVatRate "%s"', (v) => {
    expect(bad({ defaultVatRate: v })).toBeGreaterThan(0);
  });

  it('rejects a JSON number for defaultVatRate (money is a string)', () => {
    expect(bad({ defaultVatRate: 7 })).toBeGreaterThan(0);
  });

  it.each([1, 30, 365])('accepts defaultQuoteValidDays %s', (v) => {
    expect(bad({ defaultQuoteValidDays: v })).toBe(0);
  });

  it.each([0, 366, 1.5, '30', null])('rejects defaultQuoteValidDays %s', (v) => {
    expect(bad({ defaultQuoteValidDays: v })).toBeGreaterThan(0);
  });
});

describe('UpdateCompanySettingsDto templateConfig', () => {
  it('rejects null (400, not a 500 in the merge)', () => {
    const { errors } = parse({ templateConfig: null });
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('templateConfig');
  });

  it.each([
    ['a string', 'x'],
    ['a number', 1],
    ['an array', []],
  ])('rejects %s', (_label, templateConfig) => {
    expect(bad({ templateConfig })).toBeGreaterThan(0);
  });

  it('accepts it left out, empty or partial', () => {
    expect(bad({})).toBe(0);
    expect(bad({ templateConfig: {} })).toBe(0);
    expect(bad({ templateConfig: { showLogo: false } })).toBe(0);
  });
});
