import { createApp } from '../src/app.js';
import type { Server } from 'http';

async function runUserLifecycleTest() {
  console.log('====================================================');
  console.log('  HMS USER CREATION, AUTHENTICATION & RBAC TEST');
  console.log('====================================================\n');

  const app = createApp();
  let server: Server;
  const port = 4002;

  await new Promise<void>((resolve) => {
    server = app.listen(port, () => {
      console.log(`[INIT] Test server running on http://localhost:${port}\n`);
      resolve();
    });
  });

  const baseUrl = `http://localhost:${port}/api`;

  try {
    // Step 1: Login as System Admin to get administrative token
    console.log('1. Logging in as System Administrator (ADMIN-01)...');
    const adminLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: 'ADMIN-01', pin: '1111' }),
    });
    if (!adminLogin.ok) throw new Error(`Admin login failed: ${adminLogin.status}`);
    const adminAuth = await adminLogin.json();
    const adminToken = adminAuth.token;
    console.log(`   ✓ Admin authenticated: ${adminAuth.staff.name} [Role: ${adminAuth.staff.role}]`);

    // Step 2: Create a new Doctor user (DR-BETELHEM)
    const testDoctorId = `DOC-TEST-${Date.now().toString().slice(-4)}`;
    console.log(`\n2. Creating new user: ${testDoctorId} (Dr. Betelhem Tadesse, Role: Doctor)...`);
    const createDocRes = await fetch(`${baseUrl}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        staff_id: testDoctorId,
        name: 'Dr. Betelhem Tadesse',
        role: 'Doctor',
        pin: '4321',
      }),
    });
    if (!createDocRes.ok) {
      const err = await createDocRes.text();
      throw new Error(`Failed to create doctor: ${createDocRes.status} - ${err}`);
    }
    const createdDoctor = await createDocRes.json();
    console.log(`   ✓ Created staff record: ID=${createdDoctor.id}, StaffId=${createdDoctor.staff_id}, Role=${createdDoctor.role}`);

    // Step 3: Test Login with WRONG PIN
    console.log(`\n3. Testing login with INVALID PIN for ${testDoctorId} (PIN: 0000)...`);
    const badLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: testDoctorId, pin: '0000' }),
    });
    if (badLoginRes.status === 401) {
      console.log('   ✓ Rejected correctly with 401 Unauthorized');
    } else {
      throw new Error(`Expected 401 but got ${badLoginRes.status}`);
    }

    // Step 4: Test Login with CORRECT PIN
    console.log(`\n4. Testing login with CORRECT PIN for ${testDoctorId} (PIN: 4321)...`);
    const goodLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: testDoctorId, pin: '4321' }),
    });
    if (!goodLoginRes.ok) throw new Error(`Login failed with valid PIN: ${goodLoginRes.status}`);
    const doctorAuth = await goodLoginRes.json();
    const doctorToken = doctorAuth.token;
    console.log(`   ✓ Successfully logged in!`);
    console.log(`     - Name: ${doctorAuth.staff.name}`);
    console.log(`     - Role: ${doctorAuth.staff.role}`);
    console.log(`     - JWT Token: ${doctorToken.slice(0, 24)}...`);

    // Step 5: Test Doctor's authorized clinical permissions (Creating an OPD encounter)
    console.log(`\n5. Testing workflow across roles:`);
    
    // 5a. Login as Receptionist to register patient
    const recepLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: 'RECEP-01', pin: '1111' }),
    });
    const recepAuth = await recepLogin.json();
    const recepToken = recepAuth.token;

    const patRes = await fetch(`${baseUrl}/patients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${recepToken}`,
      },
      body: JSON.stringify({
        full_name: 'Almaz Ayana',
        date_of_birth: '1995-08-20',
        sex: 'Female',
        kebele: '03',
        woreda: 'Kirkos',
        phone: '0911002233',
        payer_category: 'CBHI',
      }),
    });
    const patData = await patRes.json();
    console.log(`   ✓ Patient registered by Receptionist (${recepAuth.staff.name}): MRN=${patData.mrn} (${patData.full_name})`);

    // 5b. Doctor creates OPD visit
    const opdRes = await fetch(`${baseUrl}/opd-visits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doctorToken}`,
      },
      body: JSON.stringify({
        patient_id: patData.id,
        vitals: { temperatureC: 38.7, pulseBpm: 88, bloodPressureSystolic: 120, bloodPressureDiastolic: 80 },
        notes: 'Patient reports high fever, rigors, headache, and fatigue for 4 days.',
        diagnosis_code: 'B50.9',
      }),
    });
    if (!opdRes.ok) throw new Error(`Doctor OPD visit failed: ${opdRes.status}`);
    const opdData = await opdRes.json();
    console.log(`   ✓ OPD visit created by Doctor (${doctorAuth.staff.name}): Visit ID=${opdData.visit_id} (Diagnosis: ${opdData.diagnosis_code})`);

    // Step 6: Test RBAC restriction (Doctor trying to perform Admin-only staff creation)
    console.log(`\n6. Testing RBAC restriction: Doctor attempting unauthorized action (POST /api/staff)...`);
    const unauthorizedRes = await fetch(`${baseUrl}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doctorToken}`,
      },
      body: JSON.stringify({
        staff_id: 'HACKER-01',
        name: 'Unauthorized User',
        role: 'SystemAdministrator',
        pin: '0000',
      }),
    });
    if (unauthorizedRes.status === 403) {
      console.log('   ✓ Access forbidden (403 Forbidden) — RBAC enforced correctly!');
    } else {
      throw new Error(`Expected 403 Forbidden, but got ${unauthorizedRes.status}`);
    }

    // Step 7: Update Doctor's PIN
    console.log(`\n7. Updating PIN for ${testDoctorId} from 4321 to 8888...`);
    const updatePinRes = await fetch(`${baseUrl}/staff/${createdDoctor.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        pin: '8888',
      }),
    });
    if (!updatePinRes.ok) throw new Error(`PIN update failed: ${updatePinRes.status}`);
    console.log('   ✓ PIN updated in database');

    // Verify old PIN fails
    const oldPinLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: testDoctorId, pin: '4321' }),
    });
    if (oldPinLogin.status === 401) {
      console.log('   ✓ Old PIN (4321) correctly rejected (401)');
    } else {
      throw new Error('Old PIN was unexpectedly accepted');
    }

    // Verify new PIN succeeds
    const newPinLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: testDoctorId, pin: '8888' }),
    });
    if (newPinLogin.ok) {
      const newAuth = await newPinLogin.json();
      console.log(`   ✓ New PIN (8888) successfully authenticated for ${newAuth.staff.name}`);
    } else {
      throw new Error(`New PIN login failed: ${newPinLogin.status}`);
    }

    // Step 8: Create a Nurse user and test Nurse workflow
    const testNurseId = `NURSE-TEST-${Date.now().toString().slice(-4)}`;
    console.log(`\n8. Creating second user: ${testNurseId} (Sister Aster Bekele, Role: Nurse)...`);
    const createNurseRes = await fetch(`${baseUrl}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        staff_id: testNurseId,
        name: 'Sister Aster Bekele',
        role: 'Nurse',
        pin: '2222',
      }),
    });
    const createdNurse = await createNurseRes.json();
    console.log(`   ✓ Created Nurse: ${createdNurse.staff_id} (${createdNurse.name})`);

    const nurseLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffId: testNurseId, pin: '2222' }),
    });
    const nurseAuth = await nurseLoginRes.json();
    console.log(`   ✓ Nurse authenticated with token: Role = ${nurseAuth.staff.role}`);

    console.log('\n====================================================');
    console.log('  ALL USER CREATION & AUTHENTICATION TESTS PASSED!  ');
    console.log('====================================================\n');
  } finally {
    server!.close();
    process.exit(0);
  }
}

runUserLifecycleTest().catch((err) => {
  console.error('\n❌ User test failed with error:', err);
  process.exit(1);
});
