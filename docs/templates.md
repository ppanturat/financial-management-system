# Print templates (A4)

What the three A4 PDFs (quotation, invoice, receipt) show, converted from docs/assignment/Financial_Document_Templates.docx. The code is in `frontend/components/pdf/`.
- Values in [brackets] come from company_settings or the document.
- All three share the same header: logo top left, company details beside or below it.
- Optional header_text and footer_text come from settings.

## Shared header
```
[Company Logo]
[Company Name]
[Company Address]
Tel: [Phone] | Email: [Email]
Tax ID: [Tax ID]
--------------------------------------------
```

## Item table (quotation and invoice)
| No. | Description | Quantity | Unit Price | Total |
| --- | --- | --- | --- | --- |
| 1 | [Item] | [Qty] | [Price] | [Line total] |

Below the table, right aligned:
- Subtotal: [Subtotal]
- VAT ([Rate]%): [VAT amount]
- Grand Total: [Total]

Note: the original Word template repeats the item rows and totals block in the invoice by mistake. Print them once.

## 1. Quotation
```
QUOTATION
Quotation No.: [Q-YYYYMMDD-####]
Date: [DD/MM/YYYY]
Valid Until: [DD/MM/YYYY]
Customer Name: [Customer Name]
Customer Address: [Customer Address]
Contact: [Customer Email / Phone]
```
Item table and totals.

Notes:
- This quotation is valid for [days between issue date and valid until] days from the issue date.
- Prices exclude VAT; VAT is shown separately.
- Please confirm acceptance by signing and returning this quotation.

```
Prepared by: [Creator name]   Date: [Created date]
Approved by: [Admin name]     Date: [Approved date]
```

## 2. Invoice
```
INVOICE
Invoice No.: [INV-YYYYMMDD-####]
Invoice Date: [DD/MM/YYYY]
Due Date: [DD/MM/YYYY]
Customer Name: [Customer Name]
Customer Address: [Customer Address]
Payment Terms: [e.g. Within 15 days]
```
Item table and totals.

```
Bank Name: [Bank Name]
Account Name: [Account Name]
Account Number: [Account No.]
SWIFT Code: [Code]
Payment Reference: [Invoice No.]
```

Notes:
- Please make payment before the due date.
- For proof of payment, please email [Finance email].

```
Issued by: [Creator name]     Date: [Created date]
Approved by: [Admin name]     Date: [Approved date]
```

## 3. Receipt
```
RECEIPT
Receipt No.: [RC-YYYYMMDD-####]
Receipt Date: [DD/MM/YYYY]
Customer Name: [Customer Name]
Customer Address: [Customer Address]
Related Invoice: [Invoice No.]
--------------------------------------------
[x] Bank Transfer  [ ] Cash  [ ] Credit Card   (tick the method used)
Amount Received: [Amount]
Payment Date: [DD/MM/YYYY]
Transaction Reference: [Reference]

Received by: [Received by or approving admin]
Signature: ______________________

Thank you for your business!
```
Amount Received is not in the Word template but the spec requires it, so add it.

## Status on print
- DRAFT, SUBMITTED or REJECTED: show a light diagonal "DRAFT" watermark, and leave "Approved by" blank.
- APPROVED: no watermark, fill in "Approved by" and date.

## Template editor and snapshots
- Admins set the accent colour, the three titles, the on/off sections (logo, bank details, notes, signature lines) and optional terms at Settings > Print template (`/settings/template`, admin menu; [D24](DECISIONS.md#d24)).
- Approved documents print with the copy of the template saved when they were approved (`template_snapshot`, [D29](DECISIONS.md#d29)). Other documents print with the current template.
- The DRAFT watermark always stays; the template cannot turn it off.
