# Design rules

The screens are drawn on the design canvas: https://claude.ai/artifact/RmKrU1wEovvGiHCRMQAmWx (pages: Start, Documents, Admin and account, Style).
- Build to the canvas.
- If the canvas and this file disagree, ask B (Risa).

## Type
- Screens: Poppins (Latin) + Prompt (Thai), from Google Fonts. Weights 400, 500, 600.
- PDFs: Poppins only. No Thai text in PDFs for now ([D26](DECISIONS.md#d26)).
- Page title 30 / 600 / forest 900. Section title 16 / 600. Body 14-15. Labels 13 / 500. Hints 12, muted.

## Colours
| Token | Hex | Use |
| --- | --- | --- |
| forest-900 | #12352B | headings, selected nav (gradient end), toasts |
| forest-700 | #22604D | selected nav (gradient start), Approve button |
| lime-500 / lime-300 | #86D02A / #B4EA5C | primary button (Submit), selected filter chip. Text on lime is forest-900 |
| lime-50 | #F1F9E4 | light card tint |
| backdrop / surface / card | #E9ECEF / #F6F7F5 / #FFFFFF | page / app shell / cards |
| text / muted | #16201C / #6B7570 | body / secondary text and placeholders |
| lavender-500 / 600 | #7B6CF0 / #5B4AD6 | accent: progress bars, chart bars, unread dot, focus ring, avatars |
| lavender-text | #5243C9 | links and accent text (6.0:1 on white) |
| lavender-50 / line | #EEECFE / #D7D2FB | secondary button (+ Add line), info banners |

## Status colours (fixed meaning, never decoration)
| Status | Text | Background | Dot |
| --- | --- | --- | --- |
| Draft | #4E5A63 | #EEF1F3 | #C9CFCB |
| Submitted | #9A5B00 | #FFEFCC | #F2A81B |
| Approved | #1D6B33 | #E1F4E3 | #2E9E4F |
| Rejected / delete / error | #B3261E | #FDE6E4 | #D93A2F |

- The accent (lavender) is never a status. Lime is never a status: Approved green is darker so it never reads as a button.
- Badges: sentence case ("Submitted"), 13 / 600, fully rounded.

## Buttons (height 44, radius 12)
- Primary (Submit, Record payment): lime gradient, forest text. One per screen.
- Approve: forest gradient, white text.
- Secondary (Cancel, Download PDF): white, 1px #E4E8E5 border.
- Reject: white, 2px #C2261D outline, #B3261E text, no fill. Opens a dialog that needs a reason.
- Delete: solid red gradient (#E5493E to #C2261D), white text. Always confirms. Only for Draft or Rejected.
- Sign out (sidebar and mobile More): secondary at rest. On hover, keyboard focus and press it turns red: text #B3261E on #FDE6E4 (5.5:1) with a #D93A2F border. #D93A2F is not used for the text there, because it is only 3.8:1 on #FDE6E4.

## Layout
- Desktop: white sidebar. The selected item is a forest gradient with white icon and text. Admin items sit under an "ADMIN" label.
- Mobile (390 wide): bottom tab bar (Home, Quotations, Invoices, Receipts, More). The selected tab is a forest pill with a white icon. No company block on mobile screens.
- Dashboard: "Invoiced" is forest and "Received" is lavender, on the stat tiles (gradient, white text) and on the chart bars. The other tiles stay white.
- Logo: `frontend/public/mascot.png` beside "FMS" in the sidebar, on the Sign in page and as the tab icon (`app/icon.png`). Show the whole image; do not crop it.
- Header bell: top right of every page, desktop and mobile. A red badge (#D93A2F, white text) shows the unread count, "9+" above 9, and is hidden at 0. It links to Notifications. On mobile the More tab gets a red dot, and the Notifications item shows the count.
- Every list has an Actions column.
- Long lists on the dashboard show up to 5 rows. With more, a "Show all N" button expands the list in place (there is no "all documents" screen).
- Contrast: text at least 4.5:1. Touch targets at least 44px.

## Words
- Notifications (in-app, email, LINE) and toasts: `NUMBER was submitted`, `NUMBER was approved`, or `NUMBER was rejected: reason`, for example `INV-20261210-0001 was approved`.
  - This matches `notificationMessage` in `backend/src/notifications/notifications.service.ts`.
  - The reason is left out when there is none.
- Sign in and Sign out (not Log in / Log out). The activity log says "Signed in".
- Error messages say what happened, then what to do. The copy is on the "Dialogs, empty and error states" board.
- Company block on document screens: label "Issued by · your company", then name, address, Tel · Email, Tax ID.
  - Invoices add "Pay to [Bank] [Account number] · [Finance email]".
  - Hint for admins: "Printed on every document. Edit in Company settings" (link).
  - Hint for users: "Printed on every document. Only an admin can change it."
- Links on dark forest surfaces (toasts): white and underlined.

## Printing (UI)
- "Download PDF" (secondary button; icon button on mobile) sits on each document's detail screen.
- Who: a User for their own documents, an Admin for any document ([D5](DECISIONS.md#d5)).
- Draft, Submitted or Rejected print with a DRAFT watermark and a blank "Approved by" (templates.md). Approved prints clean.
- Colour, titles and sections come from the print template; approved documents use their saved copy (templates.md, [D24](DECISIONS.md#d24), [D29](DECISIONS.md#d29)).

## Building the screens (frontend)
- Shared pieces live in `frontend/components/doc/` (buttons, banners, dialogs, items editor). Reuse them for quotations and receipts instead of copying styles.
- Typed API functions go in `frontend/lib/<feature>-api.ts` and call `api()` from `lib/api.ts`.
- Forms use the browser's date picker; dates shown as text are DD/MM/YYYY. Totals typed in a form are labelled "Estimated. The server recalculates when you save."
- Not built yet from the canvas:
  - The "Issued by" company block on document screens. Company settings now exist (PRs [#24](https://github.com/ppanturat/financial-management-system/pull/24), [#29](https://github.com/ppanturat/financial-management-system/pull/29)), so it can be built.
  - The History panel. The activity log page exists ([PR #38](https://github.com/ppanturat/financial-management-system/pull/38)), so it can be built.
  - Email to customer (needs a route that sends a document to the customer).
