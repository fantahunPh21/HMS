import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import {
  invoicesService,
  AlreadyPaidError,
  NoOpenShiftError,
  PaymentError,
  ApprovalLockedError,
  type CreateInvoiceInput,
  type RecordPaymentInput,
} from './service.js';

export const invoicesRouter = Router();

// 1. Charges Ledger endpoints
invoicesRouter.get('/charges/:patientId', requireAuth, requirePermission('billing:invoice:read'), async (req, res, next) => {
  try {
    const charges = await invoicesService.listPendingCharges(req.params.patientId!);
    res.json(charges);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/charges', requireAuth, requirePermission('billing:charge:create'), async (req, res, next) => {
  try {
    const charge = await invoicesService.postCharge(req.body);
    res.status(201).json(charge);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/charges/reverse', requireAuth, requirePermission('billing:charge:reverse'), async (req, res, next) => {
  try {
    const { source_type, source_id, reason } = req.body;
    if (!source_type || !source_id || !reason) {
      res.status(400).json({ error: 'source_type, source_id, and reason are required' });
      return;
    }
    const charge = await invoicesService.reverseCharge(source_type, source_id, reason, req.user!.id);
    res.json(charge);
  } catch (err) {
    next(err);
  }
});

// 2. Draft Auto-Calculation
invoicesRouter.get('/draft/:patientId', requireAuth, requirePermission('billing:invoice:create'), async (req, res, next) => {
  try {
    const draft = await invoicesService.getDraft(req.params.patientId!);
    if (!draft) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }
    res.json(draft);
  } catch (err) {
    next(err);
  }
});

// 3. Cashier Shift Management
invoicesRouter.get('/shifts/current', requireAuth, requirePermission('billing:shift:open'), async (req, res, next) => {
  try {
    const shift = await invoicesService.getCurrentShift(req.user!.id);
    res.json(shift);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.get('/shifts', requireAuth, requirePermission('billing:shift:open'), async (req, res, next) => {
  try {
    const shifts = await invoicesService.listShifts();
    res.json(shifts);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/shifts/open', requireAuth, requirePermission('billing:shift:open'), async (req, res, next) => {
  try {
    const { opening_float } = req.body;
    const shift = await invoicesService.openShift(
      req.user!.id,
      req.user!.staffId || req.user!.id,
      Number(opening_float) || 0,
    );
    res.status(201).json(shift);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/shifts/:id/close', requireAuth, requirePermission('billing:shift:close'), async (req, res, next) => {
  try {
    const { actual_cash_counted, supervisor_id, supervisor_name, supervisor_notes } = req.body;
    if (actual_cash_counted === undefined) {
      res.status(400).json({ error: 'actual_cash_counted is required' });
      return;
    }
    const shift = await invoicesService.closeShift(
      req.params.id!,
      Number(actual_cash_counted),
      supervisor_id,
      supervisor_name,
      supervisor_notes,
    );
    res.json(shift);
  } catch (err) {
    next(err);
  }
});

// 4. Payment Collection (Split tender & Receipting)
invoicesRouter.post('/pay', requireAuth, requirePermission('billing:invoice:pay'), async (req, res, next) => {
  try {
    const input = req.body as RecordPaymentInput;
    if (!input.patient_id || !input.invoice_ids?.length || input.total_amount === undefined) {
      res.status(400).json({ error: 'patient_id, invoice_ids, and total_amount are required' });
      return;
    }
    const payment = await invoicesService.recordPayment(
      input,
      req.user!.id,
      req.user!.staffId || req.user!.id,
      req.user!.role,
    );
    res.status(201).json(payment);
  } catch (err) {
    if (err instanceof ApprovalLockedError) {
      res.set('Retry-After', String(err.retryAfter)).status(429).json({ error: err.message });
      return;
    }
    if (err instanceof PaymentError) {
      res.status(409).json({ error: err.message });
      return;
    }
    if (err instanceof NoOpenShiftError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
});

// 5. Invoices CRUD & Void
invoicesRouter.get('/', requireAuth, requirePermission('billing:invoice:read'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json(await invoicesService.list(status));
  } catch (err) {
    next(err);
  }
});

invoicesRouter.get('/:id', requireAuth, requirePermission('billing:invoice:read'), async (req, res, next) => {
  try {
    const invoice = await invoicesService.getById(req.params.id!);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/', requireAuth, requirePermission('billing:invoice:create'), async (req, res, next) => {
  try {
    const input = req.body as CreateInvoiceInput;
    if (!input.patient_id || !Array.isArray(input.line_items) || input.line_items.length === 0) {
      res.status(400).json({ error: 'patient_id and at least one line_item are required' });
      return;
    }
    const invoice = await invoicesService.create(input, req.user!.id);
    res.status(201).json(invoice);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/:id/pay', requireAuth, requirePermission('billing:invoice:pay'), async (req, res, next) => {
  try {
    const invoice = await invoicesService.pay(req.params.id!, req.user!.id);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json(invoice);
  } catch (err) {
    if (err instanceof AlreadyPaidError || err instanceof PaymentError) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});

invoicesRouter.post('/:id/void', requireAuth, requirePermission('billing:invoice:void'), async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason) {
      res.status(400).json({ error: 'reason is required to void an invoice' });
      return;
    }
    const invoice = await invoicesService.voidInvoice(req.params.id!, reason, req.user!.id);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.patch('/:id/amount', requireAuth, requirePermission('billing:invoice:update'), async (req, res, next) => {
  try {
    const { amount, reason } = req.body;
    if (typeof amount !== 'number' || isNaN(amount) || amount < 0) {
      res.status(400).json({ error: 'amount must be a non-negative number' });
      return;
    }
    const invoice = await invoicesService.updateAmount(req.params.id!, amount, req.user!.id, reason);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json(invoice);
  } catch (err) {
    if (err instanceof AlreadyPaidError) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});

// 6. Refunds & Credit Notes
invoicesRouter.post('/refunds', requireAuth, requirePermission('billing:refund:create'), async (req, res, next) => {
  try {
    const { payment_id, invoice_id, amount, reason } = req.body;
    if (!payment_id || !invoice_id || !amount || !reason) {
      res.status(400).json({ error: 'payment_id, invoice_id, amount, and reason are required' });
      return;
    }
    const refund = await invoicesService.requestRefund(payment_id, invoice_id, Number(amount), reason, req.user!.id);
    res.status(201).json(refund);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/refunds/:id/approve', requireAuth, requirePermission('billing:refund:approve'), async (req, res, next) => {
  try {
    const refund = await invoicesService.approveRefund(req.params.id!, req.user!.id);
    res.json(refund);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/credit-notes', requireAuth, requirePermission('billing:invoice:update'), async (req, res, next) => {
  try {
    const { invoice_id, patient_id, amount, reason } = req.body;
    if (!invoice_id || !patient_id || !amount || !reason) {
      res.status(400).json({ error: 'invoice_id, patient_id, amount, and reason are required' });
      return;
    }
    const creditNote = await invoicesService.createCreditNote(invoice_id, patient_id, Number(amount), reason, req.user!.id);
    res.status(201).json(creditNote);
  } catch (err) {
    next(err);
  }
});

// 7. Financial Clearance
invoicesRouter.get('/clearance/:patientId', requireAuth, requirePermission('billing:invoice:read'), async (req, res, next) => {
  try {
    const admissionId = typeof req.query.admission_id === 'string' ? req.query.admission_id : undefined;
    const report = await invoicesService.getFinancialClearance(req.params.patientId!, admissionId);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/clearance/:patientId/override', requireAuth, requirePermission('billing:clearance:override'), async (req, res, next) => {
  try {
    const { admission_id, reason } = req.body;
    if (!reason) {
      res.status(400).json({ error: 'reason is required for financial clearance override' });
      return;
    }
    const override = await invoicesService.overrideFinancialClearance(req.params.patientId!, admission_id, reason, req.user!.id);
    res.status(201).json(override);
  } catch (err) {
    next(err);
  }
});
