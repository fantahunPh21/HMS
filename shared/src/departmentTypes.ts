/**
 * Department types from the guide's Section 5 (`departments.type`).
 */
export const DEPARTMENT_TYPES = ['OPD', 'Ward', 'Lab', 'Pharmacy', 'Billing'] as const;

export type DepartmentType = (typeof DEPARTMENT_TYPES)[number];

export function isDepartmentType(value: string): value is DepartmentType {
  return (DEPARTMENT_TYPES as readonly string[]).includes(value);
}
