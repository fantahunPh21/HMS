import type { Knex } from 'knex';
import type {
  Charge,
  CashierShift,
  Payment,
  PaymentMethod,
  RefundRecord,
  CreditNote,
  FinancialClearanceReport,
} from '@hms/shared';
import { DEFAULT_ROLE_PERMISSIONS, OPD_CONSULTATION_FEE, type Role } from '@hms/shared';
import { verifyPin } from '../auth/pin.js';
import { registerAttempt, clearFailedAttempts } from '../auth/pinAttempts.js';
import { db } from '../../db/knex.js';
import { generateNextDocumentId } from '../../db/sequences.js';
import { recordAuditLog } from '../../middleware/auditLog.js';
import { computeInvoiceTotal, type InvoiceLineItem } from './billingCalculation.js';

export interface CreateInvoiceInput {
  id?: string;
  patient_id: string;
  encounter_type?: string;
  encounter_id?: string;
  charge_ids?: string[];
  line_items: InvoiceLineItem[];
  payer_category?: string;
  discount_amount?: number;
  tax_amount?: number;
  shift_id?: string;
}

export interface RecordPaymentInput {
  patient_id: string;
  shift_id?: string;
  invoice_ids: string[];
  total_amount: number;
  tendered_amount: number;
  change_amount?: number;
  method: PaymentMethod;
  reference_number?: string;
  idempotency_key?: string;
  notes?: string;
  waiver_reason?: string;
  supervisor_staff_id?: string;
  supervisor_pin?: string;
}

export class AlreadyPaidError extends Error {
  constructor() {
    super('This invoice has already been paid');
    this.name = 'AlreadyPaidError';
  }
}

export class NoOpenShiftError extends Error {
  constructor() {
    super('Cashier has no open shift. Please open a shift before processing payments.');
    this.name = 'NoOpenShiftError';
  }
}

const INVOICE_COLUMNS = [
  'invoices.id',
  'invoices.invoice_id',
  'invoices.patient_id',
  'patients.mrn',
  'patients.full_name',
  'invoices.encounter_type',
  'invoices.encounter_id',
  'invoices.line_items',
  'invoices.subtotal',
  'invoices.discount_amount',
  'invoices.tax_amount',
  'invoices.payer_category',
  'invoices.amount',
  'invoices.paid_amount',
  'invoices.balance_due',
  'invoices.status',
  'invoices.shift_id',
  'invoices.version',
  'invoices.created_at',
  'invoices.updated_at',
];

function invoiceQuery(executor: Knex | Knex.Transaction = db) {
  return executor('invoices').join('patients', 'invoices.patient_id', 'patients.id');
}

async function getByIdWith(executor: Knex | Knex.Transaction, id: string) {
  return invoiceQuery(executor).select(INVOICE_COLUMNS).where('invoices.id', id).first();
}

function methodForPayer(payer?: string | null) {
  const category = payer?.toLowerCase();
  if (category === 'cbhi') return 'insurance_receivable' as const;
  return category === 'feewaiver' ? ('waiver_grant' as const) : ('cash' as const);
}

const canApproveWaiver = (role: Role) =>
  (DEFAULT_ROLE_PERMISSIONS[role] ?? []).includes('billing:discount:approve');

/** Returns the approving supervisor's name and ID. Guesses are limited per requesting user. */
async function verifySupervisor(input: RecordPaymentInput, actorId: string): Promise<string> {
  const staffId = input.supervisor_staff_id?.trim();
  if (!staffId || !input.supervisor_pin) {
    throw new PaymentError('Supervisor Staff ID and PIN are required to approve a fee waiver');
  }
  const key = `waiver:${actorId}`;
  const retryAfter = await registerAttempt(key);
  if (retryAfter !== null) throw new ApprovalLockedError(retryAfter);

  const supervisor = await db('staff').where({ staff_id: staffId }).first();
  const valid =
    supervisor?.active &&
    supervisor.pin_hash &&
    canApproveWaiver(supervisor.role as Role) &&
    (await verifyPin(input.supervisor_pin, supervisor.pin_hash));
  if (!valid) {
    console.warn(`Failed waiver approval by user ${actorId} using supervisor ID ${JSON.stringify(staffId)}`);
    throw new PaymentError('Invalid supervisor credentials or insufficient approval permission');
  }
  await clearFailedAttempts(key);
  return `${supervisor.name} (${supervisor.staff_id})`;
}

export class ApprovalLockedError extends Error {
  constructor(readonly retryAfter: number) {
    super(`Too many failed approvals. Try again in ${retryAfter} seconds.`);
  }
}

/** A payment that must not be recorded: already settled, wrong amount or missing reference. */
export class PaymentError extends Error {}

const DIGITAL_METHODS = ['telebirr', 'cbe_birr', 'card_pos', 'bank_transfer'];

export const invoicesService = {
  // 1. Charges Ledger
  async postCharge(input: {
    patient_id: string;
    encounter_type?: 'opd' | 'ipd' | 'emergency';
    encounter_id?: string;
    service_code: string;
    service_description: string;
    quantity: number;
    unit_price: number;
    payer_category?: string;
    source_type: string;
    source_id: string;
  }): Promise<Charge> {
    const totalPrice = Number(input.quantity) * Number(input.unit_price);
    const existing = await db('charges')
      .where({ source_type: input.source_type, source_id: input.source_id })
      .whereNot('status', 'reversed')
      .first();

    if (existing) {
      if (existing.status === 'pending') {
        const [updated] = await db('charges')
          .where({ id: existing.id })
          .update({
            quantity: input.quantity,
            unit_price: input.unit_price,
            total_price: totalPrice,
            updated_at: db.fn.now(),
          })
          .returning('*');
        return updated;
      }
      return existing;
    }

    const [charge] = await db('charges')
      .insert({
        patient_id: input.patient_id,
        encounter_type: input.encounter_type || 'opd',
        encounter_id: input.encounter_id || null,
        service_code: input.service_code,
        service_description: input.service_description,
        quantity: input.quantity,
        unit_price: input.unit_price,
        total_price: totalPrice,
        payer_category: input.payer_category || 'cash',
        source_type: input.source_type,
        source_id: input.source_id,
        status: 'pending',
      })
      .returning('*');

    return charge;
  },

  async reverseCharge(source_type: string, source_id: string, reason: string, actorId: string) {
    const [charge] = await db('charges')
      .where({ source_type, source_id })
      .update({
        status: 'reversed',
        reversed_reason: reason,
        updated_at: db.fn.now(),
      })
      .returning('*');

    if (charge) {
      await recordAuditLog(
        { userId: actorId, tableName: 'charges', recordId: charge.id, action: 'update' },
        db,
      );
    }
    return charge;
  },

  async listPendingCharges(patientId: string): Promise<Charge[]> {
    return db('charges')
      .where({ patient_id: patientId, status: 'pending' })
      .orderBy('created_at', 'asc');
  },

  // 2. Draft Calculation (aggregates pending charges or synthesizes from encounters)
  async getDraft(patientId: string) {
    const patient = await db('patients').where({ id: patientId }).first();
    if (!patient) return undefined;

    // Fetch existing pending charges
    let pendingCharges = await this.listPendingCharges(patientId);

    // If no charges yet exist in the ledger, auto-capture from latest OPD visit and prescriptions
    if (pendingCharges.length === 0) {
      const latestVisit = await db('opd_visits')
        .where({ patient_id: patientId, is_deleted: false })
        .orderBy('created_at', 'desc')
        .first();

      if (latestVisit) {
        const settings = await db('hospital_settings').first();
        const consultFee = settings ? Number(settings.opd_consultation_fee) : OPD_CONSULTATION_FEE;
        const defaultLabFee = settings ? Number(settings.default_lab_fee ?? 100) : 100;

        // Base OPD consultation charge
        await this.postCharge({
          patient_id: patientId,
          encounter_type: 'opd',
          encounter_id: latestVisit.id,
          service_code: 'OPD-CONSULT',
          service_description: 'General Outpatient Consultation',
          quantity: 1,
          unit_price: consultFee,
          payer_category: patient.payer_category || 'cash',
          source_type: 'opd_consultation',
          source_id: latestVisit.id,
        });

        // Lab orders for this visit
        const labOrders = await db('lab_orders').where({
          visit_id: latestVisit.id,
          is_deleted: false,
        });
        for (const order of labOrders) {
          const feeRow = await db('service_fees')
            .where({ service_code: order.test_type, active: true })
            .first();
          const unitPrice = feeRow ? Number(feeRow.unit_price) : defaultLabFee;
          await this.postCharge({
            patient_id: patientId,
            encounter_type: 'opd',
            encounter_id: latestVisit.id,
            service_code: order.test_type,
            service_description: feeRow ? feeRow.service_name : `Lab Test: ${order.test_type}`,
            quantity: 1,
            unit_price: unitPrice,
            payer_category: patient.payer_category || 'cash',
            source_type: 'lab_order',
            source_id: order.id,
          });
        }

        // Dispensed prescriptions
        const prescriptions = await db('prescriptions').where({
          visit_id: latestVisit.id,
          status: 'dispensed',
        });

        for (const rx of prescriptions) {
          const items = typeof rx.items === 'string' ? JSON.parse(rx.items) : rx.items || [];
          for (const item of items) {
            const invItem = await db('inventory_items').where({ item_code: item.item_code }).first();
            const unitPrice = invItem ? Number(invItem.unit_price) : 25;
            await this.postCharge({
              patient_id: patientId,
              encounter_type: 'opd',
              encounter_id: latestVisit.id,
              service_code: item.item_code,
              service_description: invItem?.name || item.item_code,
              quantity: item.qty || 1,
              unit_price: unitPrice,
              payer_category: patient.payer_category || 'cash',
              source_type: 'prescription_dispense',
              source_id: `${rx.id}-${item.item_code}`,
            });
          }
        }

        pendingCharges = await this.listPendingCharges(patientId);
      }
    }

    const lineItems: InvoiceLineItem[] = pendingCharges.map((c) => ({
      charge_id: c.id,
      description: c.service_description,
      qty: c.quantity,
      unit_price: Number(c.unit_price),
      total_price: Number(c.total_price),
      patient_portion: c.payer_category === 'cbhi' ? Number(c.total_price) * 0.1 : Number(c.total_price),
      payer_portion: c.payer_category === 'cbhi' ? Number(c.total_price) * 0.9 : 0,
      tax_amount: 0,
    }));

    return {
      patient_id: patientId,
      payer_category: patient.payer_category || 'cash',
      line_items: lineItems,
      pending_charges: pendingCharges,
    };
  },

  // 3. Invoice Creation (Immutable once issued)
  async create(input: CreateInvoiceInput, actorId: string) {
    return db.transaction(async (trx) => {
      const subtotal = computeInvoiceTotal(input.line_items);
      const discount = Number(input.discount_amount) || 0;
      const tax = Number(input.tax_amount) || 0;
      const totalAmount = Math.max(0, subtotal - discount + tax);

      const invoiceId = await generateNextDocumentId('INV');

      const [invoice] = await trx('invoices')
        .insert({
          ...(input.id ? { id: input.id } : {}),
          invoice_id: invoiceId,
          patient_id: input.patient_id,
          encounter_type: input.encounter_type || 'opd',
          encounter_id: input.encounter_id || null,
          line_items: JSON.stringify(input.line_items),
          subtotal,
          discount_amount: discount,
          tax_amount: tax,
          payer_category: input.payer_category || 'cash',
          amount: totalAmount,
          paid_amount: 0,
          balance_due: totalAmount,
          status: 'issued',
          shift_id: input.shift_id || null,
        })
        .returning('id');

      // Mark associated charges as 'billed'
      const chargeIds = input.line_items.map((l) => l.charge_id).filter(Boolean) as string[];
      if (chargeIds.length > 0) {
        await trx('charges')
          .whereIn('id', chargeIds)
          .update({ status: 'billed', invoice_id: invoice.id, updated_at: trx.fn.now() });
      }

      await recordAuditLog(
        { userId: actorId, tableName: 'invoices', recordId: invoice.id, action: 'create' },
        trx,
      );

      return getByIdWith(trx, invoice.id);
    });
  },

  async list(status?: string) {
    const q = invoiceQuery().select(INVOICE_COLUMNS).where('invoices.is_deleted', false);
    if (status) q.andWhere('invoices.status', status);
    return q.orderBy('invoices.created_at', 'desc');
  },

  async getById(id: string) {
    return getByIdWith(db, id);
  },

  // 4. Payment Recording with Split Tender, Shift Lock & Idempotency
  async recordPayment(
    input: RecordPaymentInput,
    actorId: string,
    cashierName: string,
    actorRole?: Role,
  ): Promise<Payment> {
    // Checked before the transaction: a failed guess must stay counted, not roll back.
    const approver =
      input.method === 'waiver_grant' && actorRole !== undefined && !canApproveWaiver(actorRole)
        ? await verifySupervisor(input, actorId)
        : undefined;

    return db.transaction(async (trx) => {
      // Money always goes to the signed-in cashier's own open shift.
      const activeShift = await trx('cashier_shifts').where({ cashier_id: actorId, status: 'open' }).first();
      const shiftId: string | undefined = activeShift?.id;

      // Check idempotency key
      if (input.idempotency_key) {
        const existingPayment = await trx('payments').where({ idempotency_key: input.idempotency_key }).first();
        if (existingPayment) {
          return existingPayment;
        }
      }

      // Lock invoices with FOR UPDATE
      const targetInvoices = await trx('invoices')
        .whereIn('id', input.invoice_ids)
        .forUpdate();

      // Checked after the row lock, so two simultaneous payments cannot both pass.
      const payable = targetInvoices.filter(
        (inv) => inv.patient_id === input.patient_id && !['paid', 'void'].includes(inv.status),
      );
      if (payable.length !== input.invoice_ids.length) {
        throw new PaymentError('Invoice is already paid, void, or belongs to another patient');
      }
      const due = payable.reduce((sum, inv) => sum + Number(inv.balance_due ?? inv.amount), 0);
      const total = Number(input.total_amount);
      const method = input.method || 'cash';
      if (!shiftId && actorRole !== undefined) {
        throw new NoOpenShiftError();
      }
      if (!(total >= 0) || total > due + 0.001) {
        throw new PaymentError('Amount must not exceed the balance due');
      }
      if (method === 'cash' && !(Number(input.tendered_amount) >= total)) {
        throw new PaymentError('Cash tendered is less than the amount being paid');
      }
      if (DIGITAL_METHODS.includes(method) && !input.reference_number?.trim()) {
        throw new PaymentError('A transaction reference is required for this payment method');
      }

      let paymentNotes = input.notes || null;
      if (method === 'waiver_grant' && actorRole !== undefined) {
        const reason = (input.waiver_reason ?? input.notes ?? '').trim();
        if (!reason) {
          throw new PaymentError('A reason is required for a fee waiver');
        }
        paymentNotes = `Fee waiver approved by ${approver ?? cashierName}: ${reason}`;
      }

      let remainingPayment = Number(input.total_amount);
      const allocations: Array<{ invoice_id: string; amount: number }> = [];

      for (const inv of payable) {
        const currentBalance = Number(inv.balance_due ?? inv.amount);
        const toPay = Math.min(remainingPayment, currentBalance);

        if (toPay > 0 || currentBalance <= 0) {
          const newPaid = Number(inv.paid_amount || 0) + Math.max(0, toPay);
          const newBalance = Math.max(0, Number(inv.amount) - newPaid);
          const newStatus = newBalance === 0 ? 'paid' : 'partially_paid';

          await trx('invoices')
            .where({ id: inv.id })
            .update({
              paid_amount: newPaid,
              balance_due: newBalance,
              status: newStatus,
              version: trx.raw('version + 1'),
              updated_at: trx.fn.now(),
            });

          allocations.push({ invoice_id: inv.id, amount: Math.max(0, toPay) });
          remainingPayment -= Math.max(0, toPay);

          // If fully paid, mark charges as paid
          if (newStatus === 'paid') {
            await trx('charges').where({ invoice_id: inv.id }).update({ status: 'paid', updated_at: trx.fn.now() });
          }
        }
      }

      const receiptNumber = await generateNextDocumentId('RCT');
      const changeAmount = Number(input.change_amount) || Math.max(0, Number(input.tendered_amount) - Number(input.total_amount));

      const [payment] = await trx('payments')
        .insert({
          receipt_number: receiptNumber,
          patient_id: input.patient_id,
          shift_id: shiftId || null,
          cashier_id: actorId,
          cashier_name: cashierName,
          total_amount: input.total_amount,
          tendered_amount: input.tendered_amount,
          change_amount: changeAmount,
          method: input.method || 'cash',
          reference_number: input.reference_number || null,
          status: 'completed',
          allocations: JSON.stringify(allocations),
          idempotency_key: input.idempotency_key || null,
          notes: paymentNotes,
        })
        .returning('*');

      // Update shift collections
      if (shiftId) {
        if (method === 'cash') {
          await trx('cashier_shifts')
            .where({ id: shiftId })
            .update({
              total_collected_cash: trx.raw('total_collected_cash + ?', [input.total_amount]),
              expected_cash_drawer: trx.raw('expected_cash_drawer + ?', [input.total_amount]),
              updated_at: trx.fn.now(),
            });
        } else if (DIGITAL_METHODS.includes(method)) {
          // Insurance claims and waivers are not money collected, so they add to neither total.
          await trx('cashier_shifts')
            .where({ id: shiftId })
            .update({
              total_collected_digital: trx.raw('total_collected_digital + ?', [input.total_amount]),
              updated_at: trx.fn.now(),
            });
        }
      }

      await recordAuditLog(
        { userId: actorId, tableName: 'payments', recordId: payment.id, action: 'create' },
        trx,
      );

      return payment;
    });
  },

  // 5. Legacy pay method backward compatibility
  async pay(id: string, actorId: string) {
    const inv = await db('invoices').where({ id }).first();
    if (!inv) return undefined;
    if (inv.status === 'paid') throw new AlreadyPaidError();
    // This one-step route has no reason or supervisor fields, so it cannot waive.
    if (methodForPayer(inv.payer_category) === 'waiver_grant') {
      throw new PaymentError('Fee waivers need supervisor approval: use the payment dialog');
    }

    await this.recordPayment(
      {
        patient_id: inv.patient_id,
        invoice_ids: [id],
        total_amount: Number(inv.balance_due ?? inv.amount),
        tendered_amount: Number(inv.balance_due ?? inv.amount),
        method: methodForPayer(inv.payer_category),
      },
      actorId,
      'System Cashier',
    );

    return getByIdWith(db, id);
  },

  // 6. Void Invoice
  async voidInvoice(id: string, reason: string, actorId: string) {
    return db.transaction(async (trx) => {
      const inv = await trx('invoices').where({ id }).first();
      if (!inv) return undefined;

      await trx('invoices')
        .where({ id })
        .update({
          status: 'void',
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      // Release charges back to pending
      await trx('charges')
        .where({ invoice_id: id })
        .update({ status: 'pending', invoice_id: null, updated_at: trx.fn.now() });

      await recordAuditLog(
        { userId: actorId, tableName: 'invoices', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },

  // 7. Cashier Shift Lifecycle
  async openShift(cashierId: string, cashierName: string, openingFloat: number): Promise<CashierShift> {
    const active = await db('cashier_shifts').where({ cashier_id: cashierId, status: 'open' }).first();
    if (active) return active;

    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const shiftNumber = `SHIFT-${today}-${cashierId.slice(-4)}-${Date.now().toString().slice(-4)}`;

    const [shift] = await db('cashier_shifts')
      .insert({
        shift_number: shiftNumber,
        shift_date: new Date().toISOString().slice(0, 10),
        cashier_id: cashierId,
        cashier_name: cashierName,
        opening_float: openingFloat,
        opening_float_cents: Math.round(openingFloat * 100),
        expected_cash_drawer: openingFloat,
        status: 'open',
      })
      .returning('*');

    return shift;
  },

  async closeShift(
    shiftId: string,
    actualCashCounted: number,
    supervisorId?: string,
    supervisorName?: string,
    supervisorNotes?: string,
  ): Promise<CashierShift> {
    const shift = await db('cashier_shifts').where({ id: shiftId }).first();
    if (!shift) throw new Error('Shift not found');

    const expected = Number(shift.expected_cash_drawer);
    const overShort = Number(actualCashCounted) - expected;

    const [closed] = await db('cashier_shifts')
      .where({ id: shiftId })
      .update({
        actual_cash_counted: actualCashCounted,
        over_short_amount: overShort,
        status: 'closed',
        closed_at: db.fn.now(),
        supervisor_id: supervisorId || null,
        supervisor_name: supervisorName || null,
        supervisor_notes: supervisorNotes || null,
        updated_at: db.fn.now(),
      })
      .returning('*');

    return closed;
  },

  async getCurrentShift(cashierId: string): Promise<CashierShift | null> {
    const shift = await db('cashier_shifts').where({ cashier_id: cashierId, status: 'open' }).first();
    return shift || null;
  },

  async listShifts(): Promise<CashierShift[]> {
    return db('cashier_shifts').orderBy('opened_at', 'desc').limit(50);
  },

  // 8. Refunds & Credit Notes
  async requestRefund(paymentId: string, invoiceId: string, amount: number, reason: string, actorId: string): Promise<RefundRecord> {
    const [refund] = await db('refunds')
      .insert({
        payment_id: paymentId,
        invoice_id: invoiceId,
        amount,
        reason,
        requested_by: actorId,
        status: 'pending',
      })
      .returning('*');

    return refund;
  },

  async approveRefund(refundId: string, approverId: string) {
    const [refund] = await db('refunds')
      .where({ id: refundId })
      .update({
        status: 'approved',
        approved_by: approverId,
        updated_at: db.fn.now(),
      })
      .returning('*');

    return refund;
  },

  async createCreditNote(invoiceId: string, patientId: string, amount: number, reason: string, actorId: string): Promise<CreditNote> {
    const creditNoteId = await generateNextDocumentId('CRN');
    const [note] = await db('credit_notes')
      .insert({
        credit_note_id: creditNoteId,
        invoice_id: invoiceId,
        patient_id: patientId,
        amount,
        reason,
        issued_by: actorId,
      })
      .returning('*');

    return note;
  },

  // 9. Financial Clearance Inspector & Override
  async getFinancialClearance(patientId: string, admissionId?: string): Promise<FinancialClearanceReport> {
    const patient = await db('patients').where({ id: patientId }).first();
    const unpaidInvoices = await db('invoices')
      .where({ patient_id: patientId })
      .whereIn('status', ['issued', 'partially_paid'])
      .where('is_deleted', false);

    const totalBalanceDue = unpaidInvoices.reduce((sum, inv) => sum + Number(inv.balance_due ?? inv.amount), 0);

    const override = await db('financial_clearances')
      .where({ patient_id: patientId, is_overridden: true })
      .orderBy('created_at', 'desc')
      .first();

    const canDischarge = totalBalanceDue === 0 || Boolean(override);

    return {
      patient_id: patientId,
      patient_name: patient?.full_name,
      mrn: patient?.mrn,
      admission_id: admissionId || null,
      can_discharge: canDischarge,
      unsettled_invoices_count: unpaidInvoices.length,
      total_balance_due: totalBalanceDue,
      is_overridden: Boolean(override),
      override_reason: override?.override_reason,
      override_by: override?.override_by,
      override_at: override?.override_at,
    };
  },

  async overrideFinancialClearance(patientId: string, admissionId: string | undefined, reason: string, actorId: string) {
    const [override] = await db('financial_clearances')
      .insert({
        patient_id: patientId,
        admission_id: admissionId || null,
        can_discharge: true,
        is_overridden: true,
        override_reason: reason,
        override_by: actorId,
        override_at: db.fn.now(),
      })
      .returning('*');

    return override;
  },

  async updateAmount(id: string, newAmount: number, actorId: string, _reason?: string) {
    return db.transaction(async (trx) => {
      const invoice = await trx('invoices').where({ id }).first();
      if (!invoice) return undefined;
      if (invoice.status === 'paid') {
        throw new AlreadyPaidError();
      }
      if (typeof newAmount !== 'number' || isNaN(newAmount) || newAmount < 0) {
        throw new Error('Invalid amount: must be a non-negative number');
      }

      await trx('invoices')
        .where({ id })
        .update({
          amount: newAmount,
          balance_due: Math.max(0, newAmount - Number(invoice.paid_amount || 0)),
          version: trx.raw('version + 1'),
          updated_at: trx.fn.now(),
        });

      await recordAuditLog(
        { userId: actorId, tableName: 'invoices', recordId: id, action: 'update' },
        trx,
      );

      return getByIdWith(trx, id);
    });
  },
};
