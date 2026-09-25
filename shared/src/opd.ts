/**
 * Enhanced OPD Workflow, State Machine, NEWS2 Early Warning Scoring,
 * Prescribing Safety Rules, and Encounter Closure Gates.
 */

import type { Role } from './roles.js';

export const OPD_STATUSES = [
  'waiting', // Checked in by Reception, waiting for Triage
  'in_triage', // Nurse currently recording vitals
  'waiting_doctor', // Triaged, waiting in Doctor queue
  'in_consultation', // Doctor actively consulting
  'consultation_done', // Consultation done, orders placed, awaiting lab/Rx/billing fulfillment
  'completed', // All closure gates met, encounter closed
  'cancelled', // Cancelled prior to care
  'no_show', // Patient failed to show up
  'left_without_being_seen', // Patient left before doctor consultation
] as const;

export type OpdStatus = (typeof OPD_STATUSES)[number];

export interface EncounterEventLog {
  id: string;
  encounter_id: string;
  from_status: OpdStatus | null;
  to_status: OpdStatus;
  actor_id: string;
  actor_name?: string;
  duration_seconds?: number | null;
  notes?: string | null;
  created_at: string;
}

export interface EncounterAddendum {
  id: string;
  author_id: string;
  author_name: string;
  author_role: string;
  note: string;
  timestamp: string;
}

export interface ClosureGateStatus {
  canClose: boolean;
  blockers: string[];
  pendingLabOrders: number;
  unacknowledgedCriticals: number;
  undispensedPrescriptions: number;
  isBillSettled: boolean;
}

/**
 * Validates whether a requested transition is permitted per role and state machine.
 */
export function validateOpdTransition(
  currentStatus: OpdStatus,
  targetStatus: OpdStatus,
  userRole: Role | string,
): { allowed: boolean; reason?: string } {
  // Exit states can be triggered from early stages
  if (['cancelled', 'no_show', 'left_without_being_seen'].includes(targetStatus)) {
    if (['completed', 'cancelled', 'no_show', 'left_without_being_seen'].includes(currentStatus)) {
      return { allowed: false, reason: `Cannot exit encounter from terminal state ${currentStatus}` };
    }
    return { allowed: true };
  }

  switch (currentStatus) {
    case 'waiting':
      if (targetStatus === 'in_triage') {
        if (!['Nurse', 'Doctor', 'Admin', 'SystemAdministrator'].includes(userRole)) {
          return { allowed: false, reason: 'Only Nurses or Doctors can initiate triage' };
        }
        return { allowed: true };
      }
      if (targetStatus === 'waiting_doctor') {
        // Fast-track without triage
        return { allowed: true };
      }
      break;

    case 'in_triage':
      if (targetStatus === 'waiting_doctor') {
        return { allowed: true };
      }
      if (targetStatus === 'waiting') {
        return { allowed: true }; // Cancel triage lock
      }
      break;

    case 'waiting_doctor':
      if (targetStatus === 'in_consultation') {
        if (!['Doctor', 'Admin', 'SystemAdministrator'].includes(userRole)) {
          return { allowed: false, reason: 'Only Doctors can start consultation' };
        }
        return { allowed: true };
      }
      break;

    case 'in_consultation':
      if (targetStatus === 'consultation_done') {
        return { allowed: true };
      }
      if (targetStatus === 'waiting_doctor') {
        return { allowed: true }; // Release consultation lock
      }
      break;

    case 'consultation_done':
      if (targetStatus === 'completed') {
        return { allowed: true };
      }
      if (targetStatus === 'in_consultation') {
        // Re-open consultation for additional orders
        return { allowed: true };
      }
      break;

    case 'completed':
      return { allowed: false, reason: 'Encounter is completed and closed. Use Addenda for new notes.' };
  }

  return {
    allowed: false,
    reason: `Invalid transition from ${currentStatus} to ${targetStatus}`,
  };
}

/**
 * NEWS2 (National Early Warning Score 2) Clinical Calculator
 */
export interface News2Input {
  respirationRate?: number;
  spo2?: number;
  onOxygen?: boolean;
  systolicBp?: number;
  pulseBpm?: number;
  consciousness?: 'alert' | 'voice' | 'pain' | 'unresponsive'; // AVPU
  temperatureC?: number;
}

export interface News2Result {
  score: number;
  riskLevel: 'low' | 'low_medium' | 'medium' | 'high';
  suggestedPriority: 'routine' | 'urgent' | 'stat';
  breakdown: Record<string, number>;
}

export function calculateNews2(vitals: News2Input): News2Result {
  const breakdown: Record<string, number> = {};
  let totalScore = 0;

  // 1. Respiration Rate
  if (vitals.respirationRate !== undefined && vitals.respirationRate > 0) {
    const rr = vitals.respirationRate;
    let score = 0;
    if (rr <= 8) score = 3;
    else if (rr >= 9 && rr <= 11) score = 1;
    else if (rr >= 12 && rr <= 20) score = 0;
    else if (rr >= 21 && rr <= 24) score = 2;
    else if (rr >= 25) score = 3;
    breakdown.respiration = score;
    totalScore += score;
  }

  // 2. SpO2 (Scale 1)
  if (vitals.spo2 !== undefined && vitals.spo2 > 0) {
    const spo2 = vitals.spo2;
    let score = 0;
    if (spo2 <= 91) score = 3;
    else if (spo2 === 92 || spo2 === 93) score = 2;
    else if (spo2 === 94 || spo2 === 95) score = 1;
    else if (spo2 >= 96) score = 0;
    breakdown.spo2 = score;
    totalScore += score;
  }

  // 3. Air or Oxygen
  if (vitals.onOxygen) {
    breakdown.oxygen = 2;
    totalScore += 2;
  }

  // 4. Systolic BP
  if (vitals.systolicBp !== undefined && vitals.systolicBp > 0) {
    const sbp = vitals.systolicBp;
    let score = 0;
    if (sbp <= 90) score = 3;
    else if (sbp >= 91 && sbp <= 100) score = 2;
    else if (sbp >= 101 && sbp <= 110) score = 1;
    else if (sbp >= 111 && sbp <= 219) score = 0;
    else if (sbp >= 220) score = 3;
    breakdown.systolicBp = score;
    totalScore += score;
  }

  // 5. Pulse (Heart Rate)
  if (vitals.pulseBpm !== undefined && vitals.pulseBpm > 0) {
    const hr = vitals.pulseBpm;
    let score = 0;
    if (hr <= 40) score = 3;
    else if (hr >= 41 && hr <= 50) score = 1;
    else if (hr >= 51 && hr <= 90) score = 0;
    else if (hr >= 91 && hr <= 110) score = 1;
    else if (hr >= 111 && hr <= 130) score = 2;
    else if (hr >= 131) score = 3;
    breakdown.pulse = score;
    totalScore += score;
  }

  // 6. Consciousness (AVPU)
  if (vitals.consciousness && vitals.consciousness !== 'alert') {
    breakdown.consciousness = 3;
    totalScore += 3;
  }

  // 7. Temperature
  if (vitals.temperatureC !== undefined && vitals.temperatureC > 0) {
    const temp = vitals.temperatureC;
    let score = 0;
    if (temp <= 35.0) score = 3;
    else if (temp >= 35.1 && temp <= 36.0) score = 1;
    else if (temp >= 36.1 && temp <= 38.0) score = 0;
    else if (temp >= 38.1 && temp <= 39.0) score = 1;
    else if (temp >= 39.1) score = 2;
    breakdown.temperature = score;
    totalScore += score;
  }

  // Risk Classification
  let riskLevel: 'low' | 'low_medium' | 'medium' | 'high' = 'low';
  let suggestedPriority: 'routine' | 'urgent' | 'stat' = 'routine';

  const hasSingleScoreOf3 = Object.values(breakdown).some((s) => s >= 3);

  if (totalScore >= 7) {
    riskLevel = 'high';
    suggestedPriority = 'stat';
  } else if (totalScore >= 5 || hasSingleScoreOf3) {
    riskLevel = hasSingleScoreOf3 ? 'low_medium' : 'medium';
    suggestedPriority = 'urgent';
  } else if (totalScore >= 1) {
    riskLevel = 'low';
    suggestedPriority = 'routine';
  }

  return {
    score: totalScore,
    riskLevel,
    suggestedPriority,
    breakdown,
  };
}

/**
 * Pediatric-Aware BMI Evaluation
 */
export function evaluateBmiForAge(
  weightKg: number,
  heightCm: number,
  ageYears?: number,
): { bmi: number; category: string; isPediatric: boolean; color: string } | null {
  if (weightKg <= 0 || heightCm <= 0) return null;

  const heightM = heightCm / 100;
  const bmi = parseFloat((weightKg / (heightM * heightM)).toFixed(1));

  const isPediatric = ageYears !== undefined && ageYears < 19;

  if (isPediatric) {
    // For children & adolescents, adult BMI thresholds do not apply
    return {
      bmi,
      category: `Pediatric BMI ${bmi} (Review Age-for-Sex Percentile Chart)`,
      isPediatric: true,
      color: 'blue',
    };
  }

  // Standard Adult WHO categories
  let category = 'Normal';
  let color = 'green';
  if (bmi < 18.5) {
    category = 'Underweight';
    color = 'orange';
  } else if (bmi >= 25 && bmi < 30) {
    category = 'Overweight';
    color = 'gold';
  } else if (bmi >= 30) {
    category = 'Obese';
    color = 'red';
  }

  return {
    bmi,
    category,
    isPediatric: false,
    color,
  };
}

/**
 * Prescribing Safety Validation
 */
export interface PrescribingCheckItem {
  drugName: string;
  itemCode?: string;
}

export function checkPrescriptionSafety(
  newItem: PrescribingCheckItem,
  existingActiveDrugs: string[],
  patientAllergies: string[] = [],
): { hasWarning: boolean; warnings: string[] } {
  const warnings: string[] = [];

  const lowerDrug = newItem.drugName.toLowerCase();

  // 1. Allergy check
  for (const allergy of patientAllergies) {
    const lowerAllergy = allergy.toLowerCase();
    if (lowerDrug.includes(lowerAllergy) || (lowerAllergy === 'penicillin' && lowerDrug.includes('amoxicillin'))) {
      warnings.push(`Potential Allergy Alert: Patient has documented allergy to "${allergy}"`);
    }
  }

  // 2. Duplicate active therapy check
  for (const active of existingActiveDrugs) {
    if (active.toLowerCase() === lowerDrug) {
      warnings.push(`Duplicate Therapy Warning: Patient already has active prescription for "${active}"`);
    }
  }

  return {
    hasWarning: warnings.length > 0,
    warnings,
  };
}
