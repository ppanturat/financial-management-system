import { CreateInvoiceDto } from './create-invoice.dto.js';

/** Body of PUT /invoice/:id: a full update, same fields as create. */
export class UpdateInvoiceDto extends CreateInvoiceDto {}
