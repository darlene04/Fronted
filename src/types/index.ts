import { Request } from "express";

export type UserRole = "STUDENT" | "COMPANY";
export type ApplicationStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
export type OfferStatus = "OPEN" | "CLOSED";
export type ProcessingEventStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

export interface JwtPayload {
  sub: number;
  role: UserRole;
  email: string;
}

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobOfferRecord {
  id: number;
  companyId: number;
  title: string;
  descriptionText: string | null;
  fileUrl: string | null;
  status: OfferStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApplicationRecord {
  id: number;
  studentId: number;
  offerId: number;
  cvText: string | null;
  cvFileUrl: string | null;
  status: ApplicationStatus;
  score: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApplicationSummaryRecord {
  id: number;
  studentId: number;
  offerId: number;
  status: ApplicationStatus;
  score: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AiMissingSkill {
  skill: string;
  importance: "alta" | "media" | "baja";
  reason: string;
}

export interface AiLearningStep {
  step: number;
  title: string;
  description: string;
  estimatedTime: string;
  resources: string[];
}

export interface AiAnalysisPayload {
  compatibilityScore: number;
  strengths: string[];
  missingSkills: AiMissingSkill[];
  learningPath: AiLearningStep[];
  studentRecommendation: string;
  companySummary: string;
}

export interface AiAnalysisResultRecord {
  id: number;
  applicationId: number;
  compatibilityScore: number;
  strengthsJson: string;
  missingSkillsJson: string;
  learningPathJson: string;
  recommendation: string;
  companySummary: string;
  rawResponse: string;
  createdAt: Date;
}

export interface ProcessingEventRecord {
  id: number;
  applicationId: number;
  status: ProcessingEventStatus;
  retryCount: number;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface QueueMessageBody {
  applicationId: number;
  eventId: number;
}
