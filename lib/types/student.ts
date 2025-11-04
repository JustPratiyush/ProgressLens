export type RiskLevel = "safe" | "warning" | "critical";

export interface Intervention {
  id: string;
  date: string;
  note: string;
  by?: string;
}

export interface Student {
  id: string;
  name: string;
  email: string;
  class: string;
  riskLevel: RiskLevel;
  riskScore: number;
  // New fields aligned with DB schema and API
  unitsApproved: number;
  enrollmentRate: number;
  financialRisk: number;
  academicGrade: number;

  // Legacy fields kept for backward compatibility
  attendance: number;
  averageGrade: number;
  lastActivity: string;
  mentor?: string;
  interventions: Intervention[];
}
