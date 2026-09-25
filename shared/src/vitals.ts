/**
 * Shape of the `opd_visits.vitals` jsonb column — documents the expected
 * fields for the client form and server code without constraining the
 * column itself (guide Phase 1 step 4: "vitals entry").
 */
export interface Vitals {
  temperatureC?: number;
  pulseBpm?: number;
  respiratoryRate?: number;
  bloodPressureSystolic?: number;
  bloodPressureDiastolic?: number;
  spo2?: number;
  weightKg?: number;
  heightCm?: number;
}
