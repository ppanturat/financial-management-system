import { describe, expect, it } from 'vitest';
import {
  contrastWithWhite,
  DEFAULT_TEMPLATE_CONFIG,
  hasUnsupportedText,
  isReadableAccent,
  mergeTemplateConfig,
  resolveTemplateConfig,
} from './template-config.js';

describe('resolveTemplateConfig', () => {
  it('returns the defaults for {} and for garbage', () => {
    expect(resolveTemplateConfig({})).toEqual(DEFAULT_TEMPLATE_CONFIG);
    expect(resolveTemplateConfig(null)).toEqual(DEFAULT_TEMPLATE_CONFIG);
    expect(resolveTemplateConfig('x')).toEqual(DEFAULT_TEMPLATE_CONFIG);
    expect(resolveTemplateConfig([1])).toEqual(DEFAULT_TEMPLATE_CONFIG);
  });

  it('keeps valid values and upper-cases the colour', () => {
    const c = resolveTemplateConfig({ accentColor: '#1a237e', showLogo: false, terms: ' Pay in 15 days ' });
    expect(c.accentColor).toBe('#1A237E');
    expect(c.showLogo).toBe(false);
    expect(c.terms).toBe('Pay in 15 days');
  });

  it('falls back per field for invalid values', () => {
    const c = resolveTemplateConfig({
      accentColor: 'red',
      titles: { quotation: '', invoice: 'x'.repeat(31), receipt: 'PAYMENT RECEIPT' },
      showNotes: 'yes',
      terms: '   ',
    });
    expect(c.accentColor).toBe(DEFAULT_TEMPLATE_CONFIG.accentColor);
    expect(c.titles).toEqual({ quotation: 'QUOTATION', invoice: 'INVOICE', receipt: 'PAYMENT RECEIPT' });
    expect(c.showNotes).toBe(true);
    expect(c.terms).toBeNull();
  });

  it('rejects an accent that is too light for white text', () => {
    expect(resolveTemplateConfig({ accentColor: '#FFFF00' }).accentColor).toBe(DEFAULT_TEMPLATE_CONFIG.accentColor);
  });
});

describe('contrast', () => {
  it('knows dark from light', () => {
    expect(contrastWithWhite('#000000')).toBeGreaterThan(20);
    expect(isReadableAccent('#12352B')).toBe(true);
    expect(isReadableAccent('#FFFFFF')).toBe(false);
    expect(isReadableAccent('#12352')).toBe(false);
  });
});

describe('mergeTemplateConfig', () => {
  const stored = { accentColor: '#1A237E', titles: { invoice: 'TAX INVOICE' }, terms: 'Old terms' };

  it('keeps stored values for fields that are not sent', () => {
    const m = mergeTemplateConfig(stored, { showLogo: false });
    expect(m.accentColor).toBe('#1A237E');
    expect(m.titles.invoice).toBe('TAX INVOICE');
    expect(m.terms).toBe('Old terms');
    expect(m.showLogo).toBe(false);
  });

  it('merges titles one by one', () => {
    const m = mergeTemplateConfig(stored, { titles: { quotation: 'OFFER' } });
    expect(m.titles).toEqual({ quotation: 'OFFER', invoice: 'TAX INVOICE', receipt: 'RECEIPT' });
  });

  it('clears terms with null or ""', () => {
    expect(mergeTemplateConfig(stored, { terms: null }).terms).toBeNull();
    expect(mergeTemplateConfig(stored, { terms: '' }).terms).toBeNull();
  });

  it('works on an empty stored value', () => {
    expect(mergeTemplateConfig({}, {})).toEqual(DEFAULT_TEMPLATE_CONFIG);
  });
});

describe('hasUnsupportedText (D26: Poppins has no Thai)', () => {
  it.each([
    'QUOTATION',
    'Tax invoice / Facture',
    'café è ñ đ',
    'Pay within 15 days – 50% (THB 1,000.00) #1 & more',
    '© ABC Co., Ltd. ® ™',
    'Line one\nLine two',
  ])('allows %j', (text) => {
    expect(hasUnsupportedText(text)).toBe(false);
  });

  it.each([
    ['Thai letters', 'ใบเสร็จ'],
    ['the baht sign', 'Total ฿100'],
    ['Chinese', '报价单'],
    ['Cyrillic', 'Счёт'],
    ['an emoji', 'Thanks \u{1F600}'],
    ['Thai mixed into English', 'Invoice ใบ'],
  ])('refuses %s', (_label, text) => {
    expect(hasUnsupportedText(text)).toBe(true);
  });
});
