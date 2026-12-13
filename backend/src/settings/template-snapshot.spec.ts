import { fakeInvoiceRow } from '../../test/invoice-fixtures.js';
import { fakeQuotationRow } from '../../test/quotation-fixtures.js';
import { fakeReceiptRow } from '../../test/receipt-fixtures.js';
import { toInvoice, toInvoiceListItem } from '../invoice/invoice.mapper.js';
import {
  toQuotation,
  toQuotationListItem,
} from '../quotation/quotation.mapper.js';
import { toReceipt, toReceiptListItem } from '../receipt/receipt.mapper.js';
import {
  DEFAULT_TEMPLATE_CONFIG,
  mergeTemplateConfig,
  readTemplateSnapshot,
  snapshotOf,
} from './template-config.js';

/** A transaction whose company_settings row holds `templateConfig`. */
const txWith = (templateConfig: unknown) => ({
  companySettings: {
    findUnique: vi.fn(async (_args: unknown) => ({ templateConfig })),
  },
});

const ORANGE = {
  accentColor: '#9A3412',
  titles: { invoice: 'TAX INVOICE' },
  terms: 'Old terms',
};

describe('readTemplateSnapshot (D29)', () => {
  it('reads row 1 and returns the complete template', async () => {
    const tx = txWith(ORANGE);
    const snap = await readTemplateSnapshot(tx as never);
    expect(tx.companySettings.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { templateConfig: true },
    });
    expect(snap).toEqual({
      ...DEFAULT_TEMPLATE_CONFIG,
      accentColor: '#9A3412',
      titles: { ...DEFAULT_TEMPLATE_CONFIG.titles, invoice: 'TAX INVOICE' },
      terms: 'Old terms',
    });
  });

  it('gives the defaults for {} and for a missing settings row', async () => {
    expect(await readTemplateSnapshot(txWith({}) as never)).toEqual(
      DEFAULT_TEMPLATE_CONFIG,
    );
    const noRow = { companySettings: { findUnique: vi.fn(async () => null) } };
    expect(await readTemplateSnapshot(noRow as never)).toEqual(
      DEFAULT_TEMPLATE_CONFIG,
    );
  });
});

describe('snapshotOf (D29)', () => {
  it('is null until approved, and complete otherwise (also for a backfilled {})', () => {
    expect(snapshotOf(null)).toBeNull();
    expect(snapshotOf(undefined)).toBeNull();
    expect(snapshotOf({})).toEqual(DEFAULT_TEMPLATE_CONFIG);
  });
});

describe('approved documents keep their template (D29)', () => {
  // Approve copies the template; then the admin changes the company template.
  async function approvedThenChanged() {
    const snapshot = await readTemplateSnapshot(txWith(ORANGE) as never);
    const changed = mergeTemplateConfig(ORANGE, {
      accentColor: '#1A237E',
      titles: { invoice: 'INVOICE' },
      terms: 'New terms',
      showLogo: false,
    });
    return { snapshot, changed };
  }

  it.each([
    [
      'quotation',
      (s: unknown) =>
        toQuotation(
          fakeQuotationRow({
            status: 'APPROVED',
            templateSnapshot: s as never,
          }),
        ),
    ],
    [
      'invoice',
      (s: unknown) =>
        toInvoice(
          fakeInvoiceRow({ status: 'APPROVED', templateSnapshot: s as never }),
        ),
    ],
    [
      'receipt',
      (s: unknown) =>
        toReceipt(
          fakeReceiptRow({ status: 'APPROVED', templateSnapshot: s as never }),
        ),
    ],
  ])(
    'a later template change does not change the %s PDF data',
    async (_kind, map) => {
      const { snapshot, changed } = await approvedThenChanged();
      // The stored row only holds the snapshot, so the response cannot follow the new template.
      const json = map(snapshot);
      expect(json.templateSnapshot).toEqual(snapshot);
      expect(json.templateSnapshot).toMatchObject({
        accentColor: '#9A3412',
        titles: { invoice: 'TAX INVOICE' },
        terms: 'Old terms',
        showLogo: true,
      });
      expect(json.templateSnapshot).not.toEqual(changed);
    },
  );

  it('documents that are not approved have no snapshot (the PDF uses the current template)', () => {
    for (const status of ['DRAFT', 'SUBMITTED', 'REJECTED'] as const) {
      expect(
        toQuotation(fakeQuotationRow({ status })).templateSnapshot,
      ).toBeNull();
      expect(toInvoice(fakeInvoiceRow({ status })).templateSnapshot).toBeNull();
      expect(toReceipt(fakeReceiptRow({ status })).templateSnapshot).toBeNull();
    }
  });

  it('list rows do not carry the snapshot (only single-document responses do)', () => {
    const snap = { ...DEFAULT_TEMPLATE_CONFIG } as never;
    expect(
      toQuotationListItem(fakeQuotationRow({ templateSnapshot: snap })),
    ).not.toHaveProperty('templateSnapshot');
    expect(
      toInvoiceListItem(fakeInvoiceRow({ templateSnapshot: snap })),
    ).not.toHaveProperty('templateSnapshot');
    expect(
      toReceiptListItem(fakeReceiptRow({ templateSnapshot: snap })),
    ).not.toHaveProperty('templateSnapshot');
  });
});
