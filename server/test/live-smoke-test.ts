import { createApp } from '../src/app.js';
import type { Server } from 'http';

async function runLiveTest() {
  console.log('=== STARTING HMS LIVE SMOKE TEST ===\n');

  const app = createApp();
  let server: Server;
  const port = 4001;

  await new Promise<void>((resolve) => {
    server = app.listen(port, () => {
      console.log(`Test server running on port ${port}`);
      resolve();
    });
  });

  const baseUrl = `http://localhost:${port}/api`;

  try {
    // 1. Health Check
    console.log('1. Testing /api/health...');
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthData = await healthRes.json();
    console.log('   Health status:', healthData);

    // 2. Authentication: Login as Admin and Doctor
    console.log('\n2. Testing /api/auth/login...');
    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: 'ADMIN-01', pin: '1111' }),
    });
    if (!adminLoginRes.ok) throw new Error(`Admin login failed: ${adminLoginRes.status}`);
    const adminAuth = await adminLoginRes.json();
    const adminToken = adminAuth.token;
    console.log(`   Logged in as: ${adminAuth.staff.name} (${adminAuth.staff.role})`);

    const docLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: 'DOC-01', pin: '1111' }),
    });
    const docAuth = await docLoginRes.json();
    const docToken = docAuth.token;
    console.log(`   Logged in as: ${docAuth.staff.name} (${docAuth.staff.role})`);

    // 3. Register Patient
    console.log('\n3. Testing Patient Registration (POST /api/patients)...');
    const patientRes = await fetch(`${baseUrl}/patients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        full_name: 'Tariku Worku',
        date_of_birth: '1992-04-15',
        sex: 'Male',
        kebele: '05',
        woreda: 'Kirkos',
        phone: '0911556677',
        payer_category: 'CBHI',
      }),
    });
    const patient = await patientRes.json();
    console.log(`   Registered Patient: ${patient.mrn} — ${patient.full_name} (ID: ${patient.id})`);

    // 4. OPD Consultation
    console.log('\n4. Testing OPD Visit (POST /api/opd-visits)...');
    const opdRes = await fetch(`${baseUrl}/opd-visits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${docToken}`,
      },
      body: JSON.stringify({
        patient_id: patient.id,
        vitals: { temperatureC: 38.2, pulseBpm: 88, bloodPressureSystolic: 120, bloodPressureDiastolic: 80 },
        notes: 'Complaining of fever and chills for 3 days.',
        diagnosis_code: 'B50.9',
      }),
    });
    const opdVisit = await opdRes.json();
    console.log(`   Created OPD Visit: ${opdVisit.visit_id} with diagnosis ${opdVisit.diagnosis_code}`);

    // 5. Lab Order
    console.log('\n5. Testing Lab Order Lifecycle...');
    const labRes = await fetch(`${baseUrl}/lab-orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${docToken}`,
      },
      body: JSON.stringify({
        visit_id: opdVisit.id,
        test_type: 'RDT_MALARIA',
      }),
    });
    const labOrder = await labRes.json();
    console.log(`   Ordered Lab Test: ${labOrder.order_id} (${labOrder.test_type})`);

    // Collect sample
    const collectRes = await fetch(`${baseUrl}/lab-orders/${labOrder.id}/collect`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const collected = await collectRes.json();
    console.log(`   Sample collected: status = ${collected.status}`);

    // Enter result
    const resultRes = await fetch(`${baseUrl}/lab-orders/${labOrder.id}/result`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        result: 'Positive for P. falciparum',
        flagged: true,
      }),
    });
    const resulted = await resultRes.json();
    console.log(`   Entered result: "${resulted.result}" (Flagged: ${resulted.flagged})`);

    // 6. Pharmacy Prescription & Dispense
    console.log('\n6. Testing Pharmacy Prescription...');
    const rxRes = await fetch(`${baseUrl}/prescriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${docToken}`,
      },
      body: JSON.stringify({
        visit_id: opdVisit.id,
        items: [{ item_code: 'DRUG-0001', qty: 10, dose: '1 capsule TID' }],
      }),
    });
    const rx = await rxRes.json();
    console.log(`   Created Prescription: ${rx.rx_id}`);

    // Dispense
    const dispenseRes = await fetch(`${baseUrl}/prescriptions/${rx.id}/dispense`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!dispenseRes.ok) {
      const errText = await dispenseRes.text();
      throw new Error(`Dispense failed with ${dispenseRes.status}: ${errText}`);
    }
    const dispensed = await dispenseRes.json();
    console.log(`   Dispensed: status = ${dispensed.status}`);

    // 7. Referral Out
    console.log('\n7. Testing Referrals...');
    const refRes = await fetch(`${baseUrl}/referrals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${docToken}`,
      },
      body: JSON.stringify({
        patient_id: patient.id,
        direction: 'out',
        facility: 'Tikur Anbessa Specialized Hospital (TASH)',
        reason: 'Specialized tropical medicine review',
      }),
    });
    const referral = await refRes.json();
    console.log(`   Created Outbound Referral: ${referral.referral_id} to ${referral.facility}`);

    // 8. Billing & Invoice
    console.log('\n8. Testing Billing & Invoices...');
    const invRes = await fetch(`${baseUrl}/invoices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        patient_id: patient.id,
        line_items: [
          { description: 'OPD Consultation', qty: 1, unit_price: 50 },
          { description: 'Malaria RDT Lab', qty: 1, unit_price: 75 },
        ],
        payer_category: 'CBHI',
      }),
    });
    const invoice = await invRes.json();
    console.log(`   Generated Invoice: ${invoice.invoice_id} — Amount: ETB ${invoice.amount} (${invoice.payer_category})`);

    // Pay invoice
    const payRes = await fetch(`${baseUrl}/invoices/${invoice.id}/pay`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const paidInvoice = await payRes.json();
    console.log(`   Paid Invoice: status = ${paidInvoice.status}`);

    // 9. Longitudinal Patient EMR
    console.log('\n9. Testing Longitudinal Patient Record (EMR)...');
    const emrRes = await fetch(`${baseUrl}/patients/${patient.id}/emr`, {
      headers: { Authorization: `Bearer ${docToken}` },
    });
    const emr = await emrRes.json();
    console.log(`   Patient EMR Timeline Encounters: ${emr.timeline.length}`);
    console.log(`   Patient Problem List:`, emr.problem_list);
    console.log(`   Patient Medications: ${emr.medications.length}`);
    console.log(`   Patient Lab History: ${emr.lab_history.length}`);

    // 10. Reports & DHIS2 Export Preview
    console.log('\n10. Testing Reports & DHIS2 Export Preview...');
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const reportRes = await fetch(`${baseUrl}/hmis-exports/preview?period=${period}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const reportData = await reportRes.json();
    console.log(`   HMIS Aggregated OPD Consultations: ${reportData.opd.total_visits}`);
    console.log(`   HMIS Top Diagnoses:`, reportData.opd.top_diagnoses);
    console.log(`   HMIS Revenue:`, reportData.billing);

    // Generate DHIS2 JSON Export
    const exportRes = await fetch(`${baseUrl}/hmis-exports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        period,
        format: 'json',
        submitted: true,
      }),
    });
    const exportResult = await exportRes.json();
    console.log(`   Generated DHIS2 Export: ${exportResult.export.export_id} (${exportResult.filename})`);

    // 11. Hospital Analytics Dashboard
    console.log('\n11. Testing Hospital Management Analytics...');
    const analyticsRes = await fetch(`${baseUrl}/analytics/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!analyticsRes.ok) {
      const errText = await analyticsRes.text();
      throw new Error(`Analytics dashboard failed with ${analyticsRes.status}: ${errText}`);
    }
    const analyticsData = await analyticsRes.json();
    console.log(`   Hospital Bed Capacity: ${analyticsData.bed_occupancy.total_beds} beds`);
    console.log(`   Hospital Activity (Today):`, analyticsData.activity.today);

    console.log('\n=== ALL LIVE SMOKE TESTS COMPLETED SUCCESSFULLY! ===');
  } finally {
    server!.close();
  }
}

runLiveTest().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
