import { invoiceSchema, renderInvoicePdf } from '../engines/invoice';
import { serveWorker } from './client';

serveWorker({
  render: async (input: unknown) => renderInvoicePdf(invoiceSchema.parse(input)),
});
