# Live checks

A click-through test of the live site as an Admin and as a User, done by hand before the demo. Automated tests are in the README ("Run the checks and tests").

Run on the live site, **in order**: later tests use documents made earlier. Copy values from the **Type this** column.

Write `PASS` or `FAIL` in the last column. For a fail, add the message you saw under the table and tell the owner at once (A = Dear, B = Risa, C = P).

## Before you start

| # | Check |
| --- | --- |
| 1 | Risa's PR is merged and deployed |
| 2 | Dear has run `npm run db:migrate` for [PR #56](https://github.com/ppanturat/financial-management-system/pull/56) and [PR #59](https://github.com/ppanturat/financial-management-system/pull/59) (both done 13 Dec). If not, stop |
| 3 | You have the live link and an admin account from Dear, shared privately. Never write a password in this file |
| 4 | Two windows side by side: **ADMIN** (normal) and **USER** (private/incognito) |

## 1. Sign in and create the test user (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 1.1 | ADMIN | Open the live link and sign in |  |  | PASS |
| 1.2 | ADMIN | Menu **Users** > **New user**. Name | `LIVE Tester` |  | PASS |
| 1.3 | ADMIN | Email | (your own address that receives mail) |  | PASS |
| 1.4 | ADMIN | Role User, password of 8+ characters, save |  | User is listed | PASS |
| 1.5 | USER | Sign in with that account, then refresh |  | Stays signed in; no admin menus | PASS |
| 1.6 | USER | Look at sign in page, sidebar, browser tab |  | Dog logo in all three | PASS |

Notes:

## 2. Admin-only pages (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 2.1 | USER | Add to the end of the site address | `/admin/users` | Says admins only, links to dashboard | PASS |
| 2.2 | USER | Same again | `/admin/activity-logs` | Same | PASS |

Notes:

## 3. Company settings (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 3.1 | ADMIN | Menu **Company settings** |  | Loads with no error | PASS |
| 3.2 | ADMIN | Write down the current Phone: blank |  |  | PASS |
| 3.3 | ADMIN | Change Phone, **Save changes**, refresh | `02-000-0000` | New number is kept | PASS |
| 3.4 | ADMIN | Put the old number back, **Save changes** |  | Saved | PASS |
| 3.5 | ADMIN | Logo box: **Choose a file** (PNG/JPG under 2 MB), **Upload logo** |  | "Logo uploaded" (printed documents only) | PASS |

Notes:

## 4. Print template (Owner: C)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 4.1 | ADMIN | Menu **Print template**. Accent colour | `#FFFF99` | Refused as too pale | PASS |
| 4.2 | ADMIN | Accent colour, then **Save template** | `#1F4E79` | Preview turns blue (restore in test 14) | PASS |

Notes:

## 5. Write down dashboard numbers (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 5.1 | ADMIN | **Dashboard**. Invoiced this month: ฿22,466.62 |  |  | PASS |
| 5.2 | ADMIN | Received this month: ฿2,006.42 |  |  | PASS |
| 5.3 | ADMIN | Unpaid balance: ฿20,460.20 |  |  | PASS |
| 5.4 | ADMIN | Look at cards and chart |  | Invoiced green, Received purple, on both | PASS |
| 5.5 | Team | Ask others not to approve anything until test 11 is done |  |  | PASS |

Notes:

## 6. Quotation: create, submit, reject, approve (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 6.1 | ADMIN | Open **Quotations** and leave it open |  |  | PASS |
| 6.2 | USER | **Quotations** > **New quotation**. Customer name | `LIVE 13 Dec - Test Co` |  | PASS |
| 6.3 | USER | VAT rate (%) | `7` |  | PASS |
| 6.4 | USER | Line 1 Description | `Design work` |  | PASS |
| 6.5 | USER | Line 1 Qty | `2` |  | PASS |
| 6.6 | USER | Line 1 Unit price | `3000` |  | PASS |
| 6.7 | USER | **Add line**. Line 2 Description | `Setup fee` |  | PASS |
| 6.8 | USER | Line 2 Qty | `1` |  | PASS |
| 6.9 | USER | Line 2 Unit price | `4000` |  | PASS |
| 6.10 | USER | **Save draft**. Number: Q-20261214-0001 |  | Draft, total ฿10,700.00 | PASS |
| 6.11 | USER | **Edit**, Notes, **Save changes** | `test note` | Saved | PASS |
| 6.12 | USER | **Download PDF** |  | DRAFT watermark, blue headings | PASS |
| 6.13 | USER | **Submit for approval** |  | ADMIN list and bell update without refresh | PASS |
| 6.14 | ADMIN | Open it > **Reject**, reason | `Wrong price` | USER page shows Rejected and reason, no refresh | PASS |
| 6.15 | USER | **Edit** > **Save changes** > **Submit for approval** |  | Submitted | PASS |
| 6.16 | ADMIN | **Approve** |  | Approved; USER has no Edit or Delete | PASS |

Notes:

## 7. Delete a draft (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 7.1 | USER | **New quotation**. Customer name | `LIVE 13 Dec - Delete me` |  | PASS |
| 7.2 | USER | One line: description / qty / price | `x` / `1` / `100` |  | PASS |
| 7.3 | USER | **Save draft**, **Delete**, confirm |  | Gone from list | PASS |

Notes: Needs a manual refresh to show a blank new quotation and invoices. Otherwise, when click new quotation/invoices, it will pull info from the earlier quotation/invoices, saved or not. Not listed above but is the first step in item 7.1

## 8. Two invoices from the quotation (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 8.1 | USER | **Invoices** > **From quotation** > **Choose** test 6 quotation |  |  | PASS |
| 8.2 | USER | Share of the quotation (%), **Create draft invoice** | `40` | Total ฿2,996.00 | PASS |
| 8.3 | USER | **Submit for approval**. Invoice 1: INV-20261214-0002 |  | Submitted | PASS |
| 8.4 | USER | Repeat first step; share box already shows | `60` | Total ฿4,494.00 | PASS |
| 8.5 | USER | **Submit for approval**. Invoice 2: INV-20261214-0003 |  | Submitted | PASS |
| 8.6 | ADMIN | Open each invoice, **Approve** |  | Both Approved | PASS |
| 8.7 | USER | **From quotation** > **Choose** the same quotation again |  | "Nothing is left", quotation lines, **Back to quotation**, no form | PASS |
| 8.8 | USER | Open invoice 1, press the quotation number |  | Quotation opens | PASS |

Notes:

## 9. Invoice made directly (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 9.1 | USER | **Invoices** > **New invoice**. Customer name | `LIVE 13 Dec - Direct` |  | PASS |
| 9.2 | USER | Line: description | `Consulting` |  | PASS |
| 9.3 | USER | Line: qty / unit price | `1` / `500` |  | PASS |
| 9.4 | USER | **Save draft** |  | Total ฿535.00 | PASS |
| 9.5 | USER | **Edit**, qty, **Save changes** | `2` | Total ฿1,070.00 | PASS |
| 9.6 | USER | **Delete**, confirm |  | Invoice gone | PASS |

Notes:

## 10. Receipts (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 10.1 | USER | Open invoice 1 > **Record payment**. Amount | `2000` |  | PASS |
| 10.2 | USER | Method Bank transfer, today. Transaction reference | `LIVE-001` |  | PASS |
| 10.3 | USER | Received by (your name), **Submit for approval** |  | Submitted | PASS |
| 10.4 | ADMIN | Open receipt > **Approve** |  | Approved | PASS |
| 10.5 | ADMIN | Press the invoice number under the title |  | Invoice 1: paid ฿2,000.00, left ฿996.00 | PASS |
| 10.6 | USER | **Record payment**. Amount | `996.01` | Message: more than you can still record | PASS |
| 10.7 | USER | Change amount, method Cash, **Submit for approval** | `996` | Submitted | PASS |
| 10.8 | ADMIN | **Approve** |  | Invoice 1: paid ฿2,996.00, left ฿0.00 | PASS |

Notes:

## 11. Dashboard numbers (compare with test 5) (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 11.1 | ADMIN | Invoiced this month |  | Test 5 **+ ฿7,490.00** | PASS |
| 11.2 | ADMIN | Received this month |  | Test 5 **+ ฿2,996.00** | PASS |
| 11.3 | ADMIN | Unpaid balance |  | Test 5 **+ ฿4,494.00** | PASS |

Notes:

## 12. Notifications, email and LINE (Owner: B (LINE: A))

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 12.1 | USER | **Profile** > **Link LINE**, follow the two steps |  | Linked | PASS |
| 12.2 | USER | **New invoice**. Customer name | `LIVE 13 Dec - Notify` |  | PASS |
| 12.3 | USER | One line: description / qty / price | `x` / `1` / `100` |  | PASS |
| 12.4 | USER | **Submit for approval** |  | Submitted | PASS |
| 12.5 | ADMIN | Open it > **Reject**, reason | `test reject` | Rejected | PASS |
| 12.6 | USER | Check email and LINE |  | Both say rejected, with reason | PASS |
| 12.7 | USER | **Notifications** > **Unread**, mark one as read |  | List and bell count go down | PASS |
| 12.8 | ADMIN | Open a quotation, invoice and receipt notification |  | Each opens the right document | PASS |
| 12.9 | ADMIN | **Mark all as read** |  | Bell number disappears | PASS |
| 12.10 | USER | Delete the rejected invoice, then open its notification |  | "We couldn't find this document" | conditionally PASS |

Notes: Item 12.10 needs another manual refresh to properly display the "We couldn't find this document". If no manual refresh, can still click and link to the deleted doc through the notification but it still shows "We couldn't find this document" in the deleted document page.

## 13. PDFs and activity log (Owner: C (log: A))

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 13.1 | ADMIN | **Download PDF**: quotation, invoice 1, a receipt |  | No watermark; details, logo, colour, totals correct | PASS |
| 13.2 | ADMIN | **Activity logs**, User | `LIVE Tester` | Your creates, submits, deletes, sign in | PASS |

Notes:

## 14. Restore the print template (Owner: C)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 14.1 | ADMIN | **Print template** > **Reset to defaults** > **Save template** |  | Original colour back | PASS |
| 14.2 | ADMIN | **Download PDF** of the approved `LIVE 13 Dec` quotation |  | Still blue: approved documents keep their template ([D29](DECISIONS.md#d29)) | PASS |
| 14.3 | ADMIN | **Create new quotation** > **Download the new quotation** |  | Back to default accent color: Forest-900 #12352B (docs/DESIGN.md) | PASS |

Notes:

## 15. Real phone (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 15.1 | Phone | Sign in as LIVE Tester. **Invoices** > **New invoice** |  | No sideways scrolling | PASS |
| 15.2 | Phone | **Submit for approval** with the form empty |  | Jumps to first wrong field, clear message | PASS |
| 15.3 | Phone | Open invoice 1 |  | Lines show as cards | PASS |
| 15.4 | Phone | Under More, **Sign out** |  | Sign in page | PASS |

Notes:

## After testing

| # | Do |
| --- | --- |
| 1 | Leave the `LIVE 13 Dec` documents; approved ones cannot be deleted |
| 2 | Do not delete users. Ask Dear to deactivate `LIVE Tester` and `zz-test-user@example.com` after the demo |
