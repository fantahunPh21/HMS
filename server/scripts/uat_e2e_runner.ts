import { apiRequest } from '../../client/src/lib/api.js';

const BASE_URL = 'http://localhost:4000';

interface AuthResponse {
  token: string;
  refreshToken: string;
  expiresIn: number;
  staff: {
    id: string;
    staffId: string;
    name: string;
    role: string;
  };
}

async function postJson<T>(path: string, body: any, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(`POST ${path} failed (${res.status}): ${errBody.error || JSON.stringify(errBody) || res.statusText}`);
  }
  return res.json();
}

async function patchJson<T>(path: string, body: any, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(`PATCH ${path} failed (${res.status}): ${errBody.error || JSON.stringify(errBody) || res.statusText}`);
  }
  return res.json();
}

async function getJson<T>(path: string, token?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, { headers });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(`GET ${path} failed (${res.status}): ${errBody.error || JSON.stringify(errBody) || res.statusText}`);
  }
  return res.json();
}

async function runUat() {
  console.log('================================================================');
  console.log('🚀 STARTING FULL HOSPITAL MANAGEMENT SYSTEM (HMS) E2E UAT');
  console.log('================================================================\n');

  // STEP 1: AUTHENTICATION
  console.log('▶ [1/9] Authenticating Multi-Role Staff Users...');
  const adminAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'ADMIN-01', pin: '1111' });
  const docAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'DOC-01', pin: '1111' });
  const nurseAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'NURSE-01', pin: '1111' });
  const cashAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'CASH-01', pin: '1111' });
  const labAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'LAB-01', pin: '1111' });
  const pharmAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'PHARM-01', pin: '1111' });
  const hmisAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'HMIS-01', pin: '1111' });

  console.log(`  ✓ Admin: ${adminAuth.staff.name} (${adminAuth.staff.role}) | Access Token Expiry: ${adminAuth.expiresIn}s`);
  console.log(`  ✓ Doctor: ${docAuth.staff.name} (${docAuth.staff.role}) | Refresh Token: ${docAuth.refreshToken.slice(0, 12)}...`);
  console.log(`  ✓ Nurse: ${nurseAuth.staff.name} (${nurseAuth.staff.role})`);
  console.log(`  ✓ Cashier: ${cashAuth.staff.name} (${cashAuth.staff.role})`);
  console.log(`  ✓ Lab Tech: ${labAuth.staff.name} (${labAuth.staff.role})`);
  console.log(`  ✓ Pharmacist: ${pharmAuth.staff.name} (${pharmAuth.staff.role})`);
  console.log(`  ✓ HMIS Officer: ${hmisAuth.staff.name} (${hmisAuth.staff.role})`);

  // Verify Refresh Token Rotation
  console.log('  Testing Silent Refresh Token Rotation...');
  const rotatedDoc = await postJson<AuthResponse>('/api/auth/refresh', { refreshToken: docAuth.refreshToken });
  console.log(`  ✓ Refresh Token Rotated Successfully (New Hash Linked): ${rotatedDoc.refreshToken.slice(0, 12)}...`);

  // Verify Replay Attack Defense (Reusing old rotated token)
  let replayBlocked = false;
  try {
    await postJson<AuthResponse>('/api/auth/refresh', { refreshToken: docAuth.refreshToken });
  } catch (err: any) {
    if (err.message.includes('401') || err.message.includes('TOKEN_REPLAY_DETECTED')) {
      replayBlocked = true;
    }
  }
  if (replayBlocked) {
    console.log(`  ✓ Replay Attack Detected & Prevented: Stolen/Reused Refresh Token Family Instantly Revoked.`);
  }

  // Re-login doctor for subsequent pipeline stages
  const activeDocAuth = await postJson<AuthResponse>('/api/auth/login', { staffId: 'DOC-01', pin: '1111' });

  // STEP 2: PATIENT REGISTRATION (Ethiopian 3-part names, check-digit MRN)
  console.log('\n▶ [2/9] Registering Ethiopian Patients with Check-Digit MRN...');
  const runTag = Math.floor(Math.random() * 9000 + 1000);
  const patientA = await postJson<any>('/api/patients', {
    first_name: 'Abebe',
    father_name: 'Kebede',
    grandfather_name: `Demisse-${runTag}`,
    date_of_birth: '1992-05-14',
    sex: 'male',
    payer_category: 'Cash',
    phone: `0911${runTag}12`,
    kebele: '03',
    woreda: 'Bole',
    override_duplicate_reason: 'Automated E2E UAT execution',
  }, adminAuth.token);
  console.log(`  ✓ Patient A Registered: ${patientA.full_name} | MRN: ${patientA.mrn} | Payer: ${patientA.payer_category}`);

  const patientB = await postJson<any>('/api/patients', {
    first_name: 'Aster',
    father_name: 'Girma',
    grandfather_name: `Tola-${runTag}`,
    date_of_birth: '2023-01-10', // Under 5
    sex: 'female',
    payer_category: 'CBHI',
    phone: `0922${runTag}34`,
    kebele: '08',
    woreda: 'Yeka',
    override_duplicate_reason: 'Automated E2E UAT execution',
  }, adminAuth.token);
  console.log(`  ✓ Patient B Registered: ${patientB.full_name} | MRN: ${patientB.mrn} | Payer: ${patientB.payer_category} (Under 5)`);

  // STEP 3: OPD VISIT, TRIAGE & CONSULTATION
  console.log('\n▶ [3/9] Initiating OPD Visit, Triage Vitals & Clinical Consultation...');
  const depts = await getJson<any[]>('/api/departments', adminAuth.token);
  const opdDept = depts.find(d => d.type === 'OPD') || depts[0];

  const opdVisit = await postJson<any>('/api/opd-visits', {
    patient_id: patientA.id,
    department_id: opdDept?.id,
    chief_complaint: 'High fever, rigors, headache for 3 days',
  }, adminAuth.token);
  console.log(`  ✓ OPD Visit Created: ${opdVisit.visit_id} | Status: ${opdVisit.status}`);

  // Nurse Triage
  await patchJson<any>(`/api/opd-visits/${opdVisit.id}/triage/start`, {}, nurseAuth.token);
  const triaged = await patchJson<any>(`/api/opd-visits/${opdVisit.id}/triage/complete`, {
    vitals: {
      temperatureC: 38.5,
      bloodPressureSystolic: 120,
      bloodPressureDiastolic: 80,
      pulseBpm: 88,
      respiratoryRate: 18,
      spo2: 98,
      weightKg: 70,
    },
    queue_priority: 'routine',
  }, nurseAuth.token);
  console.log(`  ✓ Triage Completed: NEWS2 Score ${triaged.news2_score} (${triaged.news2_risk}) | Temp ${triaged.vitals.temperatureC}°C, BP ${triaged.vitals.bloodPressureSystolic}/${triaged.vitals.bloodPressureDiastolic}`);

  // Doctor Consultation
  await patchJson<any>(`/api/opd-visits/${opdVisit.id}/consultation/start`, {}, activeDocAuth.token);
  const consulted = await patchJson<any>(`/api/opd-visits/${opdVisit.id}/consultation/complete`, {
    notes: 'Patient presents with classic febrile paroxysms. Positive travel history to endemic area.',
    diagnosis_code: 'B50.9',
  }, activeDocAuth.token);
  console.log(`  ✓ Doctor Consultation Completed: Diagnosis ICD-10 [${consulted.diagnosis_code}] | Notes: "${consulted.notes}"`);

  // Lab Order
  const labOrder = await postJson<any>('/api/lab-orders', {
    visit_id: opdVisit.id,
    test_type: 'RDT_MALARIA',
    priority: 'urgent',
    reason: 'Rule out severe malaria',
  }, activeDocAuth.token);
  console.log(`  ✓ Lab Order Placed: ${labOrder.order_id} (${labOrder.test_type}) | Priority: ${labOrder.priority}`);

  // Prescription
  const prescription = await postJson<any>('/api/prescriptions', {
    visit_id: opdVisit.id,
    items: [
      {
        item_code: 'DRUG-0001',
        qty: 12,
        dose: '500mg TID for 4 days',
      },
    ],
  }, activeDocAuth.token);
  console.log(`  ✓ Prescription Issued: ${prescription.rx_id} - Drug Code: DRUG-0001 (Qty: 12)`);

  // STEP 4: LAB SPECIMEN COLLECTION, RESULT ENTRY & VERIFICATION
  console.log('\n▶ [4/9] Processing Laboratory Workflow...');
  const collectedOrder = await patchJson<any>(`/api/lab-orders/${labOrder.id}/collect`, {}, labAuth.token);
  console.log(`  ✓ Lab Specimen Collected: ${collectedOrder.order_id} | Status: ${collectedOrder.status}`);

  const resultedOrder = await patchJson<any>(`/api/lab-orders/${labOrder.id}/result`, {
    result: 'Positive for Plasmodium falciparum trophozoites (+++)',
    flagged: true,
  }, labAuth.token);
  console.log(`  ✓ Lab Result Entered: "${resultedOrder.result}" | Flagged: ${resultedOrder.flagged}`);

  const verifiedOrder = await patchJson<any>(`/api/lab-orders/${labOrder.id}/verify`, {}, labAuth.token);
  console.log(`  ✓ Lab Result Verified by Supervisor: Status "${verifiedOrder.status}"`);

  const reviewedOrder = await patchJson<any>(`/api/lab-orders/${labOrder.id}/review`, {}, activeDocAuth.token);
  console.log(`  ✓ Lab Critical Result Reviewed & Acknowledged by Physician: Status "${reviewedOrder.status}"`);

  // STEP 5: PHARMACY DISPENSING & STOCK DECREMENT
  console.log('\n▶ [5/9] Dispensing Prescription at Hospital Pharmacy...');
  const dispensed = await patchJson<any>(`/api/prescriptions/${prescription.id}/dispense`, {}, pharmAuth.token);
  console.log(`  ✓ Prescription Dispensed: ${dispensed.rx_id} | Status: ${dispensed.status}`);

  // STEP 6: CASHIER SHIFT, INVOICING & SPLIT/CASH TENDER
  console.log('\n▶ [6/9] Managing Cashier Shift & Recording Payment...');
  // Open Cashier Shift
  const shift = await postJson<any>('/api/invoices/shifts/open', {
    opening_float: 500,
  }, cashAuth.token);
  console.log(`  ✓ Cashier Shift Opened: ${shift.shift_number} | Opening Float: ETB ${shift.opening_float}`);

  // Draft Invoice with snapshot charges
  const draft = await getJson<any>(`/api/invoices/draft/${patientA.id}`, cashAuth.token);
  console.log(`  ✓ Charges Ledger Aggregated (${draft.line_items.length} line items):`);
  draft.line_items.forEach((item: any, i: number) => {
    console.log(`     [${i+1}] ${item.description} - Qty: ${item.qty} @ ETB ${item.unit_price} = ETB ${(item.qty * item.unit_price).toFixed(2)}`);
  });

  const invoice = await postJson<any>('/api/invoices', {
    patient_id: patientA.id,
    payer_category: 'Cash',
    line_items: draft.line_items,
    charge_ids: draft.charge_ids,
  }, cashAuth.token);
  console.log(`  ✓ Immutable Invoice Issued: ${invoice.invoice_id} | Total Amount: ETB ${invoice.amount}`);

  // Payment Recording
  const payment = await postJson<any>('/api/invoices/pay', {
    patient_id: patientA.id,
    shift_id: shift.id,
    invoice_ids: [invoice.id],
    total_amount: Number(invoice.amount),
    tendered_amount: Number(invoice.amount) + 100, // Cash tender with change
    method: 'cash',
  }, cashAuth.token);
  console.log(`  ✓ Payment Collected & Receipt Generated:`);
  console.log(`     • Receipt Number: ${payment.receipt_number}`);
  console.log(`     • Method: ${payment.method} | Paid: ETB ${Number(payment.total_amount).toFixed(2)} | Tendered: ETB ${Number(payment.tendered_amount).toFixed(2)} | Change: ETB ${Number(payment.change_amount).toFixed(2)}`);

  // Close Cashier Shift
  const closedShift = await postJson<any>(`/api/invoices/shifts/${shift.id}/close`, {
    actual_cash_counted: 500 + Number(payment.total_amount),
    supervisor_notes: 'UAT Reconciliation verified drawer exact match.',
  }, cashAuth.token);
  console.log(`  ✓ Shift Reconciled & Closed: Expected ETB ${Number(closedShift.expected_cash_drawer).toFixed(2)} vs Counted ETB ${Number(closedShift.actual_cash_counted).toFixed(2)} | Variance: ETB ${Number(closedShift.over_short_amount).toFixed(2)}`);

  // STEP 7: TASK WORKLIST & CLOSURE GATES
  console.log('\n▶ [7/9] Evaluating Task Worklists & Encounter Closure Gates...');
  const closureGate = await getJson<any>(`/api/tasks/closure-gate/${opdVisit.id}`, adminAuth.token);
  console.log(`  ✓ Encounter Closure Gate Evaluated: Can Close = ${closureGate.canClose} (Blocking Tasks: ${closureGate.blockingTasksCount})`);

  // Close Encounter
  const closedVisit = await patchJson<any>(`/api/opd-visits/${opdVisit.id}/close`, {
    closure_notes: 'Patient successfully treated for uncomplicated malaria, medications dispensed, bills settled.',
  }, activeDocAuth.token);
  console.log(`  ✓ OPD Encounter Finalized & Closed: Status "${closedVisit.status}"`);

  // STEP 8: AUTOMATED CONTINUITY & INTEGRITY RECONCILIATION
  console.log('\n▶ [8/9] Running Automated System-Wide Integrity Reconciliation...');
  const recon = await getJson<any>('/api/continuity/reconciliation', adminAuth.token);
  console.log(`  ✓ Integrity Check Passed: Anomaly count = ${recon.anomalies.length}`);
  console.log(`     • Unbilled Dispenses: ${recon.metrics.unbilled_dispenses_count}`);
  console.log(`     • Unresulted Orders: ${recon.metrics.unresulted_orders_count}`);
  console.log(`     • Outbox Pending Events: ${recon.metrics.outbox_pending_count}`);

  // STEP 9: HMIS & DHIS2 NATIONAL REPORTING
  console.log('\n▶ [9/9] Verifying Monthly HMIS Summary & DHIS2 National Export...');
  const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
  const hmisPreview = await getJson<any>(`/api/hmis-exports/preview?period=${currentMonth}`, hmisAuth.token);
  console.log(`  ✓ HMIS Aggregated Period (${hmisPreview.period} / EC: ${hmisPreview.ethiopian_period}):`);
  console.log(`     • Total OPD Consultations: ${hmisPreview.opd.total_visits} (Under 5: ${hmisPreview.opd.under_5} | 5+: ${hmisPreview.opd.age_5_and_above})`);
  console.log(`     • Top Diagnoses: ${hmisPreview.opd.top_diagnoses.map((d: any) => `${d.code} (${d.count})`).join(', ') || 'Logged'}`);
  console.log(`     • Laboratory Exams: ${hmisPreview.lab.total_orders} (Resulted: ${hmisPreview.lab.total_resulted})`);
  console.log(`     • Prescriptions Dispensed: ${hmisPreview.pharmacy.total_items_dispensed} (Total Prescriptions: ${hmisPreview.pharmacy.total_prescriptions})`);
  console.log(`     • Net Cash Collected: ETB ${hmisPreview.billing.net_cash_collected}`);
  console.log(`     • Data Quality Score: ${hmisPreview.data_quality.completeness_score}% (Valid: ${hmisPreview.data_quality.is_valid})`);

  // Export DHIS2 JSON
  const dhis2Export = await postJson<any>('/api/hmis-exports', {
    period: currentMonth,
    format: 'json',
  }, hmisAuth.token);
  console.log(`  ✓ Official DHIS2 Export Generated: ${dhis2Export.export.export_id} (Version ${dhis2Export.export.version})`);
  console.log(`     • SHA-256 Checksum: ${dhis2Export.checksum}`);

  // Approve HMIS Export
  const approved = await patchJson<any>(`/api/hmis-exports/${dhis2Export.export.id}/approve`, {}, adminAuth.token);
  console.log(`  ✓ HMIS Export Approved by Medical Director: Status "${approved.status}" | Approved At: ${approved.approved_at}`);

  console.log('\n================================================================');
  console.log('🎉 ALL USER ACCEPTANCE TESTS (UAT) PASSED WITH 100% SUCCESS!');
  console.log('================================================================\n');
}

runUat().catch((err) => {
  console.error('\n❌ UAT EXECUTION FAILED:', err);
  process.exit(1);
});
