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
| 1.1 | ADMIN | Open the live link and sign in |  |  | |
| 1.2 | ADMIN | Menu **Users** > **New user**. Name | `LIVE Tester` |  | |
| 1.3 | ADMIN | Email | (your own address that receives mail) |  | |
| 1.4 | ADMIN | Role User, password of 8+ characters, save |  | User is listed | |
| 1.5 | USER | Sign in with that account, then refresh |  | Stays signed in; no admin menus | |
| 1.6 | USER | Look at sign in page, sidebar, browser tab |  | Dog logo in all three | |

Notes:

## 2. Admin-only pages (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 2.1 | USER | Add to the end of the site address | `/admin/users` | Says admins only, links to dashboard | |
| 2.2 | USER | Same again | `/admin/activity-logs` | Same | |

Notes:

## 3. Company settings (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 3.1 | ADMIN | Menu **Company settings** |  | Loads with no error | |
| 3.2 | ADMIN | Write down the current Phone: ______ |  |  | |
| 3.3 | ADMIN | Change Phone, **Save changes**, refresh | `02-000-0000` | New number is kept | |
| 3.4 | ADMIN | Put the old number back, **Save changes** |  | Saved | |
| 3.5 | ADMIN | Logo box: **Choose a file** (PNG/JPG under 2 MB), **Upload logo** |  | "Logo uploaded" (printed documents only) | |

Notes:

## 4. Print template (Owner: C)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 4.1 | ADMIN | Menu **Print template**. Accent colour | `#FFFF99` | Refused as too pale | |
| 4.2 | ADMIN | Accent colour, then **Save template** | `#1F4E79` | Preview turns blue (restore in test 14) | |

Notes:

## 5. Write down dashboard numbers (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 5.1 | ADMIN | **Dashboard**. Invoiced this month: ______ |  |  | |
| 5.2 | ADMIN | Received this month: ______ |  |  | |
| 5.3 | ADMIN | Unpaid balance: ______ |  |  | |
| 5.4 | ADMIN | Look at cards and chart |  | Invoiced green, Received purple, on both | |
| 5.5 | Team | Ask others not to approve anything until test 11 is done |  |  | |

Notes:

## 6. Quotation: create, submit, reject, approve (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 6.1 | ADMIN | Open **Quotations** and leave it open |  |  | |
| 6.2 | USER | **Quotations** > **New quotation**. Customer name | `LIVE 13 Dec - Test Co` |  | |
| 6.3 | USER | VAT rate (%) | `7` |  | |
| 6.4 | USER | Line 1 Description | `Design work` |  | |
| 6.5 | USER | Line 1 Qty | `2` |  | |
| 6.6 | USER | Line 1 Unit price | `3000` |  | |
| 6.7 | USER | **Add line**. Line 2 Description | `Setup fee` |  | |
| 6.8 | USER | Line 2 Qty | `1` |  | |
| 6.9 | USER | Line 2 Unit price | `4000` |  | |
| 6.10 | USER | **Save draft**. Number: Q-______ |  | Draft, total ฿10,700.00 | |
| 6.11 | USER | **Edit**, Notes, **Save changes** | `test note` | Saved | |
| 6.12 | USER | **Download PDF** |  | DRAFT watermark, blue headings | |
| 6.13 | USER | **Submit for approval** |  | ADMIN list and bell update without refresh | |
| 6.14 | ADMIN | Open it > **Reject**, reason | `Wrong price` | USER page shows Rejected and reason, no refresh | |
| 6.15 | USER | **Edit** > **Save changes** > **Submit for approval** |  | Submitted | |
| 6.16 | ADMIN | **Approve** |  | Approved; USER has no Edit or Delete | |

Notes:

## 7. Delete a draft (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 7.1 | USER | **New quotation**. Customer name | `LIVE 13 Dec - Delete me` |  | |
| 7.2 | USER | One line: description / qty / price | `x` / `1` / `100` |  | |
| 7.3 | USER | **Save draft**, **Delete**, confirm |  | Gone from list | |

Notes:

## 8. Two invoices from the quotation (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 8.1 | USER | **Invoices** > **From quotation** > **Choose** test 6 quotation |  |  | |
| 8.2 | USER | Share of the quotation (%), **Create draft invoice** | `40` | Total ฿4,280.00 | |
| 8.3 | USER | **Submit for approval**. Invoice 1: INV-______ |  | Submitted | |
| 8.4 | USER | Repeat first step; share box already shows | `60` | Total ฿6,420.00 | |
| 8.5 | USER | **Submit for approval**. Invoice 2: INV-______ |  | Submitted | |
| 8.6 | ADMIN | Open each invoice, **Approve** |  | Both Approved | |
| 8.7 | USER | **From quotation** > **Choose** the same quotation again |  | "Nothing is left", quotation lines, **Back to quotation**, no form | |
| 8.8 | USER | Open invoice 1, press the quotation number |  | Quotation opens | |

Notes:

## 9. Invoice made directly (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 9.1 | USER | **Invoices** > **New invoice**. Customer name | `LIVE 13 Dec - Direct` |  | |
| 9.2 | USER | Line: description | `Consulting` |  | |
| 9.3 | USER | Line: qty / unit price | `1` / `500` |  | |
| 9.4 | USER | **Save draft** |  | Total ฿535.00 | |
| 9.5 | USER | **Edit**, qty, **Save changes** | `2` | Total ฿1,070.00 | |
| 9.6 | USER | **Delete**, confirm |  | Invoice gone | |

Notes:

## 10. Receipts (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 10.1 | USER | Open invoice 1 > **Record payment**. Amount | `2000` |  | |
| 10.2 | USER | Method Bank transfer, today. Transaction reference | `LIVE-001` |  | |
| 10.3 | USER | Received by (your name), **Submit for approval** |  | Submitted | |
| 10.4 | ADMIN | Open receipt > **Approve** |  | Approved | |
| 10.5 | ADMIN | Press the invoice number under the title |  | Invoice 1: paid ฿2,000.00, left ฿2,280.00 | |
| 10.6 | USER | **Record payment**. Amount | `2280.01` | Message: more than you can still record | |
| 10.7 | USER | Change amount, method Cash, **Submit for approval** | `2280` | Submitted | |
| 10.8 | ADMIN | **Approve** |  | Invoice 1: paid ฿4,280.00, left ฿0.00 | |

Notes:

## 11. Dashboard numbers (compare with test 5) (Owner: A)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 11.1 | ADMIN | Invoiced this month |  | Test 5 **+ ฿10,700.00** | |
| 11.2 | ADMIN | Received this month |  | Test 5 **+ ฿4,280.00** | |
| 11.3 | ADMIN | Unpaid balance |  | Test 5 **+ ฿6,420.00** | |

Notes:

## 12. Notifications, email and LINE (Owner: B (LINE: A))

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 12.1 | USER | **Profile** > **Link LINE**, follow the two steps |  | Linked | |
| 12.2 | USER | **New invoice**. Customer name | `LIVE 13 Dec - Notify` |  | |
| 12.3 | USER | One line: description / qty / price | `x` / `1` / `100` |  | |
| 12.4 | USER | **Submit for approval** |  | Submitted | |
| 12.5 | ADMIN | Open it > **Reject**, reason | `test reject` | Rejected | |
| 12.6 | USER | Check email and LINE |  | Both say rejected, with reason | |
| 12.7 | USER | **Notifications** > **Unread**, mark one as read |  | List and bell count go down | |
| 12.8 | ADMIN | Open a quotation, invoice and receipt notification |  | Each opens the right document | |
| 12.9 | ADMIN | **Mark all as read** |  | Bell number disappears | |
| 12.10 | USER | Delete the rejected invoice, then open its notification |  | "We couldn't find this document" | |

Notes:

## 13. PDFs and activity log (Owner: C (log: A))

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 13.1 | ADMIN | **Download PDF**: quotation, invoice 1, a receipt |  | No watermark; details, logo, colour, totals correct | |
| 13.2 | ADMIN | **Activity logs**, User | `LIVE Tester` | Your creates, submits, deletes, sign in | |

Notes:

## 14. Restore the print template (Owner: C)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 14.1 | ADMIN | **Print template** > **Reset to defaults** > **Save template** |  | Original colour back | |
| 14.2 | ADMIN | **Download PDF** of the approved `LIVE 13 Dec` quotation |  | Still blue: approved documents keep their template ([D29](DECISIONS.md#d29)) | |

Notes:

## 15. Real phone (Owner: B)

| Step | Who | Do this | Type this | You should see | Result |
| --- | --- | --- | --- | --- | --- |
| 15.1 | Phone | Sign in as LIVE Tester. **Invoices** > **New invoice** |  | No sideways scrolling | |
| 15.2 | Phone | **Submit for approval** with the form empty |  | Jumps to first wrong field, clear message | |
| 15.3 | Phone | Open invoice 1 |  | Lines show as cards | |
| 15.4 | Phone | Under More, **Sign out** |  | Sign in page | |

Notes:

## After testing

| # | Do |
| --- | --- |
| 1 | Leave the `LIVE 13 Dec` documents; approved ones cannot be deleted |
| 2 | Do not delete users. Ask Dear to deactivate `LIVE Tester` and `zz-test-user@example.com` after the demo |
