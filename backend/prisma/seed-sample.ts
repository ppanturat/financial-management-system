// Sample data for demos and testing: extra users, a filled-in company profile, and
// quotations, invoices and receipts in every status (DRAFT, SUBMITTED, APPROVED, REJECTED).
//
// Run (after `npm run db:seed`, which creates the first admin):
//   npm run db:seed:sample          add the sample data (does nothing if it is already there)
//   npm run db:seed:sample:reset    delete the sample users' documents and add them again
//
// Numbers, totals, activity logs and notifications are made the same way the API makes them
// (nextNumber, calcTotals, one log row per step, in-app notifications), so screens and PDFs
// look like real data. Real users' data is never touched.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { addDays } from '../src/common/add-days.js';
import { bangkokToday } from '../src/common/bangkok-date.js';
import { toDateOnly } from '../src/common/date-only.js';
import { nextNumber } from '../src/common/document-number.js';
import { calcTotals } from '../src/common/totals.js';
import {
  Prisma,
  PrismaClient,
  type DocStatus,
  type DocType,
  type PaymentMethod,
} from '../src/generated/prisma/client.js';

const BCRYPT_ROUNDS = 12;
const RESET = process.argv.includes('--reset');
const SAMPLE_PASSWORD = process.env.SEED_SAMPLE_PASSWORD ?? 'Sample-Pass-123';

type Tx = Prisma.TransactionClient;

const SAMPLE_USERS = [
  { key: 'somying', email: 'somying@sample.example', name: 'Somying Admin', role: 'ADMIN' },
  { key: 'somchai', email: 'somchai@sample.example', name: 'Somchai Jaidee', role: 'USER' },
  { key: 'malee', email: 'malee@sample.example', name: 'Malee Rakdee', role: 'USER' },
] as const;

type Person = { id: string; name: string };

const VERB = { SUBMITTED: 'submitted', APPROVED: 'approved', REJECTED: 'rejected' } as const;
type Outcome = 'SUBMITTED' | 'APPROVED' | 'REJECTED';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const round2 = (d: Prisma.Decimal): Prisma.Decimal =>
  d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/** What a document needs to be created in a given state. */
interface Lifecycle {
  owner: Person;
  status: DocStatus;
  /** Who approved or rejected it (required for APPROVED and REJECTED). */
  reviewer?: Person;
  rejectReason?: string;
}

const CUSTOMERS = {
  siam: {
    customerName: 'Siam Trading Co., Ltd.',
    customerAddress: '88 Silom Road, Bang Rak, Bangkok 10500',
    customerContact: 'procurement@siamtrading.example | 02-555-0101',
    customerTaxId: '0105551234567',
  },
  greenLeaf: {
    customerName: 'Green Leaf Cafe',
    customerAddress: '12 Nimman Road, Chiang Mai 50200',
    customerContact: 'owner@greenleaf.example | 053-555-0202',
    customerTaxId: null,
  },
  northern: {
    customerName: 'Northern Logistics Ltd.',
    customerAddress: '5 Airport Road, Mueang, Phuket 83000',
    customerContact: 'accounts@northernlogistics.example | 076-555-0303',
    customerTaxId: '0835559876543',
  },
} as const;

async function main(): Promise<void> {
  const connectionString = process.env.DIRECT_URL ?? required('DATABASE_URL');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const today = bangkokToday();
  const daysAgo = (n: number): string => addDays(today, -n);

  try {
    // 1. Users ---------------------------------------------------------------
    const mainAdminEmail = required('SEED_ADMIN_EMAIL').trim().toLowerCase();
    const mainAdmin = await prisma.user.findUnique({ where: { email: mainAdminEmail } });
    if (!mainAdmin) {
      throw new Error(`Admin ${mainAdminEmail} not found. Run "npm run db:seed" first.`);
    }
    const passwordHash = await bcrypt.hash(SAMPLE_PASSWORD, BCRYPT_ROUNDS);
    const people: Record<string, Person> = {
      admin: { id: mainAdmin.id, name: mainAdmin.name },
    };
    for (const u of SAMPLE_USERS) {
      // An existing sample user keeps their password; role and active flag are restored.
      const row = await prisma.user.upsert({
        where: { email: u.email },
        update: { role: u.role, isActive: true },
        create: { email: u.email, name: u.name, role: u.role, passwordHash },
      });
      people[u.key] = { id: row.id, name: row.name };
    }
    const { somying, somchai, malee, admin } = people as Record<
      'somying' | 'somchai' | 'malee' | 'admin',
      Person
    >;

    // 2. Company profile: only fills the empty placeholder, never overwrites real data
    const company = await prisma.companySettings.findUnique({ where: { id: 1 } });
    if (!company) throw new Error('company_settings row 1 is missing. Run "npm run db:seed" first.');
    if (company.companyName === '') {
      await prisma.companySettings.update({
        where: { id: 1 },
        data: {
          companyName: 'Example Software Co., Ltd.',
          address: '999 Phutthamonthon Sai 4 Road, Salaya, Nakhon Pathom 73170',
          phone: '02-123-4567',
          email: 'hello@example-software.example',
          taxId: '0105500000000',
          headerText: 'Software design and development',
          footerText: 'Thank you for your business | www.example-software.example',
          bankName: 'Example Bank',
          bankAccountName: 'Example Software Co., Ltd.',
          bankAccountNo: '123-4-56789-0',
          swiftCode: 'EXMPTHBK',
          financeEmail: 'finance@example-software.example',
        },
      });
    }

    // 3. Documents -------------------------------------------------------------
    const sampleIds = Object.values(people)
      .filter((p) => p.id !== admin.id)
      .map((p) => p.id);
    const existing = await prisma.quotation.count({ where: { createdById: { in: sampleIds } } });
    if (existing > 0 && !RESET) {
      console.log('Sample documents already exist. Use "npm run db:seed:sample:reset" to recreate them.');
      return;
    }
    if (RESET) await deleteSampleDocuments(prisma, sampleIds);

    // --- helpers (closures over `prisma`) ---
    const log = (
      tx: Tx,
      actorId: string,
      action: string,
      docType: DocType,
      docId: string,
      details: Prisma.InputJsonValue,
    ) => tx.activityLog.create({ data: { actorId, action, docType, docId, details } });

    /** In-app notification rows like notify(): SUBMITTED -> every active admin, else the owner. */
    const notify = async (
      tx: Tx,
      type: Outcome,
      docType: DocType,
      docId: string,
      number: string,
      ownerId: string,
      reason?: string,
    ): Promise<void> => {
      const recipients =
        type === 'SUBMITTED'
          ? (await tx.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })).map((u) => u.id)
          : [ownerId];
      const base = `${number} was ${VERB[type]}`;
      await tx.notification.createMany({
        data: recipients.map((userId) => ({
          userId,
          type,
          docType,
          docId,
          message: type === 'REJECTED' && reason ? `${base}: ${reason}` : base,
        })),
      });
    };

    /** Status columns, activity logs and notifications for one document's life so far. */
    const lifeEvents = async (
      tx: Tx,
      docType: DocType,
      id: string,
      number: string,
      life: Lifecycle,
    ): Promise<void> => {
      await log(tx, life.owner.id, 'CREATE', docType, id, { number });
      if (life.status === 'DRAFT') return;
      await log(tx, life.owner.id, 'SUBMIT', docType, id, { from: 'DRAFT', to: 'SUBMITTED', number });
      await notify(tx, 'SUBMITTED', docType, id, number, life.owner.id);
      if (life.status === 'SUBMITTED') return;
      if (!life.reviewer) throw new Error(`${number}: an APPROVED or REJECTED document needs a reviewer`);
      const action = life.status === 'APPROVED' ? 'APPROVE' : 'REJECT';
      await log(tx, life.reviewer.id, action, docType, id, {
        from: 'SUBMITTED',
        to: life.status,
        number,
        ...(life.rejectReason ? { reason: life.rejectReason } : {}),
      });
      await notify(tx, life.status as Outcome, docType, id, number, life.owner.id, life.rejectReason);
    };

    const stateColumns = (life: Lifecycle, now: Date) => ({
      status: life.status,
      createdById: life.owner.id,
      submittedAt: life.status === 'DRAFT' ? null : now,
      approvedById: life.status === 'APPROVED' ? life.reviewer!.id : null,
      approvedAt: life.status === 'APPROVED' ? now : null,
      rejectedById: life.status === 'REJECTED' ? life.reviewer!.id : null,
      rejectedAt: life.status === 'REJECTED' ? now : null,
      rejectReason: life.status === 'REJECTED' ? (life.rejectReason ?? null) : null,
    });

    const itemRows = (totals: ReturnType<typeof calcTotals>, descriptions: string[]) =>
      totals.lines.map((l, i) => ({
        lineNo: l.lineNo,
        description: descriptions[i]!,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
      }));

    const createQuotation = (args: {
      customer: (typeof CUSTOMERS)[keyof typeof CUSTOMERS];
      items: { description: string; quantity: string; unitPrice: string }[];
      issuedDaysAgo: number;
      validDays?: number;
      notes?: string;
      life: Lifecycle;
    }) =>
      prisma.$transaction(async (tx) => {
        const now = new Date();
        const totals = calcTotals(args.items, '7.00');
        const number = await nextNumber(tx, 'QUOTATION');
        const issue = daysAgo(args.issuedDaysAgo);
        const row = await tx.quotation.create({
          data: {
            number,
            issueDate: toDateOnly(issue),
            validUntil: toDateOnly(addDays(issue, args.validDays ?? 30)),
            notes: args.notes ?? null,
            subtotal: totals.subtotal,
            vatRate: totals.vatRate,
            vatAmount: totals.vatAmount,
            total: totals.total,
            ...args.customer,
            ...stateColumns(args.life, now),
            items: { create: itemRows(totals, args.items.map((i) => i.description)) },
          },
        });
        await lifeEvents(tx, 'QUOTATION', row.id, number, args.life);
        return row;
      });

    const createInvoice = (args: {
      customer: (typeof CUSTOMERS)[keyof typeof CUSTOMERS];
      items: { description: string; quantity: string; unitPrice: string }[];
      quotationId?: string;
      vatRate?: string;
      issuedDaysAgo: number;
      paymentTerms: string;
      termDays: number;
      notes?: string;
      life: Lifecycle;
    }) =>
      prisma.$transaction(async (tx) => {
        const now = new Date();
        const totals = calcTotals(args.items, args.vatRate ?? '7.00');
        const number = await nextNumber(tx, 'INVOICE');
        const issue = daysAgo(args.issuedDaysAgo);
        const row = await tx.invoice.create({
          data: {
            number,
            quotationId: args.quotationId ?? null,
            issueDate: toDateOnly(issue),
            dueDate: toDateOnly(addDays(issue, args.termDays)),
            paymentTerms: args.paymentTerms,
            notes: args.notes ?? null,
            subtotal: totals.subtotal,
            vatRate: totals.vatRate,
            vatAmount: totals.vatAmount,
            total: totals.total,
            ...args.customer,
            ...stateColumns(args.life, now),
            items: { create: itemRows(totals, args.items.map((i) => i.description)) },
          },
        });
        await lifeEvents(tx, 'INVOICE', row.id, number, args.life);
        return row;
      });

    /** An invoice for `percent` of a quotation, as in D22: one line "N% of quotation <number>". */
    const invoiceFromQuotation = (
      q: { id: string; number: string; subtotal: Prisma.Decimal; vatRate: Prisma.Decimal },
      customer: (typeof CUSTOMERS)[keyof typeof CUSTOMERS],
      percent: number,
      rest: Omit<Parameters<typeof createInvoice>[0], 'customer' | 'items' | 'quotationId' | 'vatRate'>,
    ) =>
      createInvoice({
        ...rest,
        customer,
        quotationId: q.id,
        vatRate: q.vatRate.toFixed(2),
        items: [
          {
            description: `${percent}% of quotation ${q.number}`,
            quantity: '1',
            unitPrice: round2(q.subtotal.times(percent).dividedBy(100)).toFixed(2),
          },
        ],
      });

    const createReceipt = (args: {
      invoice: {
        id: string;
        total: Prisma.Decimal;
        customerName: string;
        customerAddress: string | null;
        customerContact: string | null;
        customerTaxId: string | null;
      };
      percentOfInvoice: number;
      paymentMethod: PaymentMethod;
      transactionRef?: string;
      receivedBy?: string;
      paidDaysAgo: number;
      life: Lifecycle;
    }) =>
      prisma.$transaction(async (tx) => {
        const now = new Date();
        const number = await nextNumber(tx, 'RECEIPT');
        const paid = daysAgo(args.paidDaysAgo);
        const row = await tx.receipt.create({
          data: {
            number,
            invoiceId: args.invoice.id,
            receiptDate: toDateOnly(paid),
            paymentDate: toDateOnly(paid),
            amount: round2(args.invoice.total.times(args.percentOfInvoice).dividedBy(100)),
            paymentMethod: args.paymentMethod,
            transactionRef: args.transactionRef ?? null,
            receivedBy: args.receivedBy ?? null,
            customerName: args.invoice.customerName,
            customerAddress: args.invoice.customerAddress,
            customerContact: args.invoice.customerContact,
            customerTaxId: args.invoice.customerTaxId,
            ...stateColumns(args.life, now),
          },
        });
        await lifeEvents(tx, 'RECEIPT', row.id, number, args.life);
        return row;
      });

    // --- Quotations: every status, for two users ---
    const q1 = await createQuotation({
      customer: CUSTOMERS.siam,
      issuedDaysAgo: 20,
      notes: '50% deposit on confirmation.',
      items: [
        { description: 'Website redesign (10 pages)', quantity: '1', unitPrice: '45000.00' },
        { description: 'Hosting and domain setup', quantity: '1', unitPrice: '8000.00' },
        { description: 'Monthly maintenance (3 months)', quantity: '3', unitPrice: '3500.00' },
      ],
      life: { owner: somchai, status: 'APPROVED', reviewer: somying },
    });
    await createQuotation({
      customer: CUSTOMERS.greenLeaf,
      issuedDaysAgo: 3,
      items: [
        { description: 'Cafe menu mobile app', quantity: '1', unitPrice: '30000.00' },
        { description: 'QR table ordering module', quantity: '1', unitPrice: '12000.00' },
      ],
      life: { owner: somchai, status: 'SUBMITTED' },
    });
    await createQuotation({
      customer: CUSTOMERS.siam,
      issuedDaysAgo: 1,
      items: [{ description: 'Consulting (hours)', quantity: '10', unitPrice: '1800.00' }],
      life: { owner: somchai, status: 'DRAFT' },
    });
    await createQuotation({
      customer: CUSTOMERS.northern,
      issuedDaysAgo: 8,
      items: [{ description: 'Custom CRM system', quantity: '1', unitPrice: '250000.00' }],
      life: {
        owner: somchai,
        status: 'REJECTED',
        reviewer: somying,
        rejectReason: 'Scope is unclear. Please split the work into phases and resubmit.',
      },
    });
    const q5 = await createQuotation({
      customer: CUSTOMERS.northern,
      issuedDaysAgo: 15,
      items: [
        { description: 'Operations dashboard development', quantity: '1', unitPrice: '80000.00' },
        { description: 'Staff training session', quantity: '2', unitPrice: '7500.00' },
      ],
      life: { owner: malee, status: 'APPROVED', reviewer: admin },
    });
    await createQuotation({
      customer: CUSTOMERS.greenLeaf,
      issuedDaysAgo: 0,
      items: [{ description: 'Loyalty card integration', quantity: '1', unitPrice: '15000.00' }],
      life: { owner: malee, status: 'DRAFT' },
    });

    // --- Invoices: from q1 in two parts (40% + 60%, D22), from q5 in full, and direct ones ---
    const i1 = await invoiceFromQuotation(q1, CUSTOMERS.siam, 40, {
      issuedDaysAgo: 14,
      paymentTerms: 'Deposit, within 7 days',
      termDays: 7,
      life: { owner: somchai, status: 'APPROVED', reviewer: somying },
    });
    await invoiceFromQuotation(q1, CUSTOMERS.siam, 60, {
      issuedDaysAgo: 2,
      paymentTerms: 'Balance, within 15 days',
      termDays: 15,
      life: { owner: somchai, status: 'SUBMITTED' },
    });
    const q5Items = await prisma.documentItem.findMany({
      where: { quotationId: q5.id },
      orderBy: { lineNo: 'asc' },
    });
    const i3 = await createInvoice({
      customer: CUSTOMERS.northern,
      quotationId: q5.id,
      vatRate: q5.vatRate.toFixed(2),
      items: q5Items.map((i) => ({
        description: i.description,
        quantity: i.quantity.toFixed(2),
        unitPrice: i.unitPrice.toFixed(2),
      })),
      issuedDaysAgo: 10,
      paymentTerms: 'Within 30 days',
      termDays: 30,
      life: { owner: malee, status: 'APPROVED', reviewer: admin },
    });
    await createInvoice({
      customer: CUSTOMERS.greenLeaf,
      items: [{ description: 'Monthly maintenance (December)', quantity: '1', unitPrice: '5000.00' }],
      issuedDaysAgo: 0,
      paymentTerms: 'Within 15 days',
      termDays: 15,
      life: { owner: malee, status: 'DRAFT' },
    });
    await createInvoice({
      customer: CUSTOMERS.siam,
      items: [{ description: 'Hosting renewal (12 months)', quantity: '1', unitPrice: '6000.00' }],
      issuedDaysAgo: 6,
      paymentTerms: 'Within 15 days',
      termDays: 15,
      life: {
        owner: somchai,
        status: 'REJECTED',
        reviewer: somying,
        rejectReason: 'The customer tax ID is wrong. Please correct it and resubmit.',
      },
    });

    // --- Receipts: only on APPROVED invoices; non-rejected receipts stay within the invoice total (D9) ---
    await createReceipt({
      invoice: i1,
      percentOfInvoice: 100,
      paymentMethod: 'BANK_TRANSFER',
      transactionRef: 'TRF-20261205-001',
      receivedBy: 'Somchai Jaidee',
      paidDaysAgo: 9,
      life: { owner: somchai, status: 'APPROVED', reviewer: somying },
    });
    await createReceipt({
      invoice: i3,
      percentOfInvoice: 50,
      paymentMethod: 'CASH',
      receivedBy: 'Malee Rakdee',
      paidDaysAgo: 5,
      life: { owner: malee, status: 'APPROVED', reviewer: admin },
    });
    await createReceipt({
      invoice: i3,
      percentOfInvoice: 30,
      paymentMethod: 'CREDIT_CARD',
      transactionRef: 'CC-77821',
      receivedBy: 'Malee Rakdee',
      paidDaysAgo: 1,
      life: { owner: malee, status: 'SUBMITTED' },
    });
    await createReceipt({
      invoice: i3,
      percentOfInvoice: 10,
      paymentMethod: 'BANK_TRANSFER',
      transactionRef: 'TRF-WRONG-REF',
      receivedBy: 'Malee Rakdee',
      paidDaysAgo: 2,
      life: {
        owner: malee,
        status: 'REJECTED',
        reviewer: admin,
        rejectReason: 'The transaction reference does not match the bank statement.',
      },
    });
    await createReceipt({
      invoice: i3,
      percentOfInvoice: 20,
      paymentMethod: 'BANK_TRANSFER',
      paidDaysAgo: 0,
      life: { owner: malee, status: 'DRAFT' },
    });

    const counts = await Promise.all([
      prisma.quotation.count({ where: { createdById: { in: sampleIds } } }),
      prisma.invoice.count({ where: { createdById: { in: sampleIds } } }),
      prisma.receipt.count({ where: { createdById: { in: sampleIds } } }),
    ]);
    console.log(`Sample data ready: ${counts[0]} quotations, ${counts[1]} invoices, ${counts[2]} receipts.`);
    console.log('Logins (password for the sample users):', SAMPLE_PASSWORD);
    for (const u of SAMPLE_USERS) console.log(`  ${u.role.padEnd(5)} ${u.email}`);
    console.log(`  ADMIN ${mainAdminEmail} (password from SEED_ADMIN_PASSWORD)`);
  } finally {
    await prisma.$disconnect();
  }
}

/** Removes only documents made by the sample users, plus their logs and notifications. Users stay. */
async function deleteSampleDocuments(prisma: PrismaClient, ownerIds: string[]): Promise<void> {
  const [qs, invs, rcs] = await Promise.all([
    prisma.quotation.findMany({ where: { createdById: { in: ownerIds } }, select: { id: true } }),
    prisma.invoice.findMany({ where: { createdById: { in: ownerIds } }, select: { id: true } }),
    prisma.receipt.findMany({ where: { createdById: { in: ownerIds } }, select: { id: true } }),
  ]);
  const docIds = [...qs, ...invs, ...rcs].map((d) => d.id);
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { docId: { in: docIds } } }),
    prisma.activityLog.deleteMany({ where: { docId: { in: docIds } } }),
    prisma.receipt.deleteMany({ where: { id: { in: rcs.map((r) => r.id) } } }),
    prisma.invoice.deleteMany({ where: { id: { in: invs.map((i) => i.id) } } }), // items cascade
    prisma.quotation.deleteMany({ where: { id: { in: qs.map((q) => q.id) } } }), // items cascade
  ]);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
