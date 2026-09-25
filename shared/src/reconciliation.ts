export interface IntegrityAnomaly {
  code: string;
  category: 'billing' | 'clinical' | 'pharmacy' | 'ipd' | 'lab' | 'sync';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  affectedCount: number;
  entityIds: string[];
  recommendedAction: string;
}

export interface ReconciliationReport {
  generated_at: string;
  total_anomalies_count: number;
  critical_count: number;
  warning_count: number;
  anomalies: IntegrityAnomaly[];
}
