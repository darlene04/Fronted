import oracledb from "oracledb";
import { executeQuery, withTransaction } from "../config/oracle";
import { AppError } from "../middlewares/error.middleware";
import {
  AiAnalysisPayload,
  ApplicationRecord,
  ApplicationSummaryRecord,
  ApplicationStatus,
  ProcessingEventRecord
} from "../types";
import { readOracleText } from "../utils/oracle";
import { offerService } from "./offer.service";
import { queueService } from "./queue.service";

function mapApplication(row: any): ApplicationRecord {
  return {
    id: row.ID,
    studentId: row.STUDENT_ID,
    offerId: row.OFFER_ID,
    cvText: row.CV_TEXT,
    cvFileUrl: row.CV_FILE_URL,
    status: row.STATUS,
    score: row.SCORE,
    createdAt: row.CREATED_AT,
    updatedAt: row.UPDATED_AT
  };
}

function mapProcessingEvent(row: any): ProcessingEventRecord {
  return {
    id: row.ID,
    applicationId: row.APPLICATION_ID,
    status: row.STATUS,
    retryCount: row.RETRY_COUNT,
    errorMessage: row.ERROR_MESSAGE,
    createdAt: row.CREATED_AT,
    updatedAt: row.UPDATED_AT
  };
}

function mapApplicationSummary(row: any): ApplicationSummaryRecord {
  return {
    id: row.ID,
    studentId: row.STUDENT_ID,
    offerId: row.OFFER_ID,
    status: row.STATUS,
    score: row.SCORE,
    createdAt: row.CREATED_AT,
    updatedAt: row.UPDATED_AT
  };
}

class ApplicationService {
  async create(input: {
    studentId: number;
    offerId: number;
    cvText?: string | null;
    cvFileUrl?: string | null;
  }): Promise<{ applicationId: number; eventId: number }> {
    const offer = await offerService.getById(input.offerId);
    if (!offer || offer.status !== "OPEN") {
      throw new AppError("Offer not available", 400);
    }

    const result = await withTransaction(async (connection) => {
      const duplicate = await connection.execute(
        `SELECT 1
         FROM APPLICATIONS
         WHERE STUDENT_ID = :studentId
           AND OFFER_ID = :offerId`,
        {
          studentId: input.studentId,
          offerId: input.offerId
        },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if ((duplicate.rows ?? []).length > 0) {
        throw new AppError("Ya postulaste a esta oferta", 409);
      }

      const applicationInsert = await connection.execute(
        `INSERT INTO APPLICATIONS (
          ID, STUDENT_ID, OFFER_ID, CV_TEXT, CV_FILE_URL, STATUS, SCORE, CREATED_AT, UPDATED_AT
        ) VALUES (
          APPLICATIONS_SEQ.NEXTVAL, :studentId, :offerId, :cvText, :cvFileUrl, 'PENDING', NULL, SYSTIMESTAMP, SYSTIMESTAMP
        ) RETURNING ID INTO :id`,
        {
          studentId: input.studentId,
          offerId: input.offerId,
          cvText: input.cvText ?? null,
          cvFileUrl: input.cvFileUrl ?? null,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      const applicationId = applicationInsert.outBinds?.id?.[0] ?? applicationInsert.outBinds?.id;

      const eventInsert = await connection.execute(
        `INSERT INTO PROCESSING_EVENTS (
          ID, APPLICATION_ID, STATUS, RETRY_COUNT, ERROR_MESSAGE, CREATED_AT, UPDATED_AT
        ) VALUES (
          PROCESSING_EVENTS_SEQ.NEXTVAL, :applicationId, 'PENDING', 0, NULL, SYSTIMESTAMP, SYSTIMESTAMP
        ) RETURNING ID INTO :id`,
        {
          applicationId,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      const eventId = eventInsert.outBinds?.id?.[0] ?? eventInsert.outBinds?.id;

      return { applicationId, eventId };
    });

    await queueService.enqueue({
      applicationId: result.applicationId,
      eventId: result.eventId
    });

    return result;
  }

  async createPrivate(input: {
    studentId: number;
    opportunityTitle: string;
    opportunityText?: string | null;
    opportunityFileUrl?: string | null;
    cvText?: string | null;
    cvFileUrl?: string | null;
  }): Promise<{ applicationId: number; eventId: number }> {
    const result = await withTransaction(async (connection) => {
      const offerInsert = await connection.execute(
        `INSERT INTO JOB_OFFERS (
          ID, COMPANY_ID, TITLE, DESCRIPTION_TEXT, FILE_URL, STATUS, CREATED_AT, UPDATED_AT
        ) VALUES (
          JOB_OFFERS_SEQ.NEXTVAL, :studentId, :title, :descriptionText, :fileUrl, 'OPEN', SYSTIMESTAMP, SYSTIMESTAMP
        ) RETURNING ID INTO :id`,
        {
          studentId: input.studentId,
          title: input.opportunityTitle,
          descriptionText: input.opportunityText ?? null,
          fileUrl: input.opportunityFileUrl ?? null,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      const offerId = offerInsert.outBinds?.id?.[0] ?? offerInsert.outBinds?.id;

      const applicationInsert = await connection.execute(
        `INSERT INTO APPLICATIONS (
          ID, STUDENT_ID, OFFER_ID, CV_TEXT, CV_FILE_URL, STATUS, SCORE, CREATED_AT, UPDATED_AT
        ) VALUES (
          APPLICATIONS_SEQ.NEXTVAL, :studentId, :offerId, :cvText, :cvFileUrl, 'PENDING', NULL, SYSTIMESTAMP, SYSTIMESTAMP
        ) RETURNING ID INTO :id`,
        {
          studentId: input.studentId,
          offerId,
          cvText: input.cvText ?? null,
          cvFileUrl: input.cvFileUrl ?? null,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      const applicationId = applicationInsert.outBinds?.id?.[0] ?? applicationInsert.outBinds?.id;

      const eventInsert = await connection.execute(
        `INSERT INTO PROCESSING_EVENTS (
          ID, APPLICATION_ID, STATUS, RETRY_COUNT, ERROR_MESSAGE, CREATED_AT, UPDATED_AT
        ) VALUES (
          PROCESSING_EVENTS_SEQ.NEXTVAL, :applicationId, 'PENDING', 0, NULL, SYSTIMESTAMP, SYSTIMESTAMP
        ) RETURNING ID INTO :id`,
        {
          applicationId,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      const eventId = eventInsert.outBinds?.id?.[0] ?? eventInsert.outBinds?.id;

      return { applicationId, eventId };
    });

    await queueService.enqueue({
      applicationId: result.applicationId,
      eventId: result.eventId
    });

    return result;
  }

  async getById(applicationId: number): Promise<ApplicationRecord | null> {
    const result = await executeQuery<any>(
      `SELECT ID, STUDENT_ID, OFFER_ID, CV_TEXT, CV_FILE_URL, STATUS, SCORE, CREATED_AT, UPDATED_AT
       FROM APPLICATIONS
       WHERE ID = :applicationId`,
      { applicationId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = result.rows?.[0];
    return row ? mapApplication(row) : null;
  }

  async listMine(studentId: number): Promise<ApplicationSummaryRecord[]> {
    const result = await executeQuery<any>(
      `SELECT ID, STUDENT_ID, OFFER_ID, STATUS, SCORE, CREATED_AT, UPDATED_AT
       FROM APPLICATIONS
       WHERE STUDENT_ID = :studentId
       ORDER BY CREATED_AT DESC`,
      { studentId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    return (result.rows ?? []).map(mapApplicationSummary);
  }

  async getStatus(applicationId: number, requesterId: number, requesterRole: "STUDENT" | "COMPANY") {
    const application = await this.getById(applicationId);
    if (!application) {
      throw new AppError("Application not found", 404);
    }

    if (requesterRole === "STUDENT" && application.studentId !== requesterId) {
      throw new AppError("Forbidden", 403);
    }

    if (requesterRole === "COMPANY") {
      const offer = await offerService.assertCompanyOwnership(application.offerId, requesterId);
      void offer;
    }

    return application;
  }

  async getResult(applicationId: number, studentId: number) {
    const application = await this.getById(applicationId);
    if (!application) {
      throw new AppError("Application not found", 404);
    }
    if (application.studentId !== studentId) {
      throw new AppError("Forbidden", 403);
    }

    const result = await executeQuery<any>(
      `SELECT
         ar.APPLICATION_ID,
         ar.COMPATIBILITY_SCORE,
         ar.STRENGTHS_JSON,
         ar.MISSING_SKILLS_JSON,
         ar.LEARNING_PATH_JSON,
         ar.RECOMMENDATION
       FROM AI_ANALYSIS_RESULTS ar
       WHERE ar.APPLICATION_ID = :applicationId`,
      { applicationId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = result.rows?.[0];
    const strengthsJson = await readOracleText(row?.STRENGTHS_JSON);
    const missingSkillsJson = await readOracleText(row?.MISSING_SKILLS_JSON);
    const learningPathJson = await readOracleText(row?.LEARNING_PATH_JSON);
    const recommendation = await readOracleText(row?.RECOMMENDATION);

    return {
      applicationId: application.id,
      status: application.status,
      compatibilityScore: row?.COMPATIBILITY_SCORE ?? null,
      strengths: strengthsJson ? JSON.parse(strengthsJson) : [],
      missingSkills: missingSkillsJson ? JSON.parse(missingSkillsJson) : [],
      learningPath: learningPathJson ? JSON.parse(learningPathJson) : [],
      recommendation
    };
  }

  async getProcessingEvent(eventId: number): Promise<ProcessingEventRecord | null> {
    const result = await executeQuery<any>(
      `SELECT ID, APPLICATION_ID, STATUS, RETRY_COUNT, ERROR_MESSAGE, CREATED_AT, UPDATED_AT
       FROM PROCESSING_EVENTS
       WHERE ID = :eventId`,
      { eventId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = result.rows?.[0];
    return row ? mapProcessingEvent(row) : null;
  }

  async markProcessing(applicationId: number, eventId: number): Promise<void> {
    await withTransaction(async (connection) => {
      await connection.execute(
        `UPDATE APPLICATIONS
         SET STATUS = 'PROCESSING', UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :applicationId`,
        { applicationId }
      );

      await connection.execute(
        `UPDATE PROCESSING_EVENTS
         SET STATUS = 'PROCESSING', UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :eventId`,
        { eventId }
      );
    });
  }

  async completeProcessing(params: {
    applicationId: number;
    eventId: number;
    analysis: AiAnalysisPayload;
    rawResponse: string;
  }): Promise<void> {
    await withTransaction(async (connection) => {
      await connection.execute(
        `INSERT INTO AI_ANALYSIS_RESULTS (
          ID, APPLICATION_ID, COMPATIBILITY_SCORE, STRENGTHS_JSON, MISSING_SKILLS_JSON,
          LEARNING_PATH_JSON, RECOMMENDATION, COMPANY_SUMMARY, RAW_RESPONSE, CREATED_AT
        ) VALUES (
          AI_ANALYSIS_RESULTS_SEQ.NEXTVAL, :applicationId, :compatibilityScore, :strengthsJson, :missingSkillsJson,
          :learningPathJson, :recommendation, :companySummary, :rawResponse, SYSTIMESTAMP
        )`,
        {
          applicationId: params.applicationId,
          compatibilityScore: params.analysis.compatibilityScore,
          strengthsJson: JSON.stringify(params.analysis.strengths),
          missingSkillsJson: JSON.stringify(params.analysis.missingSkills),
          learningPathJson: JSON.stringify(params.analysis.learningPath),
          recommendation: params.analysis.studentRecommendation,
          companySummary: params.analysis.companySummary,
          rawResponse: params.rawResponse
        }
      );

      await connection.execute(
        `UPDATE APPLICATIONS
         SET STATUS = 'COMPLETED', SCORE = :score, UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :applicationId`,
        {
          applicationId: params.applicationId,
          score: params.analysis.compatibilityScore
        }
      );

      await connection.execute(
        `UPDATE PROCESSING_EVENTS
         SET STATUS = 'COMPLETED', ERROR_MESSAGE = NULL, UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :eventId`,
        {
          eventId: params.eventId
        }
      );
    });
  }

  async failProcessing(
    eventId: number,
    applicationId: number,
    errorMessage: string,
    options: { countAttempt?: boolean } = {}
  ): Promise<void> {
    const retryIncrement = options.countAttempt === false ? 0 : 1;

    await withTransaction(async (connection) => {
      await connection.execute(
        `UPDATE APPLICATIONS
         SET STATUS = 'FAILED', UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :applicationId`,
        { applicationId }
      );

      await connection.execute(
        `UPDATE PROCESSING_EVENTS
         SET STATUS = 'FAILED',
             RETRY_COUNT = RETRY_COUNT + :retryIncrement,
             ERROR_MESSAGE = :errorMessage,
             UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :eventId`,
        { eventId, retryIncrement, errorMessage: errorMessage.slice(0, 1000) }
      );
    });
  }

  async incrementRetry(eventId: number, applicationId: number, errorMessage: string): Promise<void> {
    await withTransaction(async (connection) => {
      await connection.execute(
        `UPDATE APPLICATIONS
         SET STATUS = 'PENDING', UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :applicationId`,
        { applicationId }
      );

      await connection.execute(
        `UPDATE PROCESSING_EVENTS
         SET STATUS = 'PENDING', RETRY_COUNT = RETRY_COUNT + 1, ERROR_MESSAGE = :errorMessage, UPDATED_AT = SYSTIMESTAMP
         WHERE ID = :eventId`,
        { eventId, errorMessage: errorMessage.slice(0, 1000) }
      );
    });
  }

  async getOfferApplicationsForCompany(offerId: number, companyId: number) {
    await offerService.assertCompanyOwnership(offerId, companyId);

    const result = await executeQuery<any>(
      `SELECT
         a.ID,
         a.STUDENT_ID,
         a.OFFER_ID,
         a.STATUS,
         a.SCORE,
         a.CREATED_AT,
         u.NAME AS STUDENT_NAME,
         u.EMAIL AS STUDENT_EMAIL,
         r.STRENGTHS_JSON,
         r.MISSING_SKILLS_JSON,
         r.COMPANY_SUMMARY
       FROM APPLICATIONS a
       INNER JOIN USERS u ON u.ID = a.STUDENT_ID
       LEFT JOIN AI_ANALYSIS_RESULTS r ON r.APPLICATION_ID = a.ID
       WHERE a.OFFER_ID = :offerId
       ORDER BY a.CREATED_AT DESC`,
      { offerId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    return Promise.all(
      (result.rows ?? []).map(async (row: any) => {
        const strengthsJson = await readOracleText(row.STRENGTHS_JSON);
        const missingSkillsJson = await readOracleText(row.MISSING_SKILLS_JSON);
        const companySummary = await readOracleText(row.COMPANY_SUMMARY);

        return {
          applicationId: row.ID,
          studentId: row.STUDENT_ID,
          studentName: row.STUDENT_NAME,
          studentEmail: row.STUDENT_EMAIL,
          status: row.STATUS as ApplicationStatus,
          compatibilityScore: row.SCORE,
          strengths: strengthsJson ? JSON.parse(strengthsJson) : [],
          missingSkills: missingSkillsJson ? JSON.parse(missingSkillsJson) : [],
          companySummary,
          createdAt: row.CREATED_AT
        };
      })
    );
  }

  async getPrivateRanking(offerId: number, companyId: number) {
    await offerService.assertCompanyOwnership(offerId, companyId);

    const result = await executeQuery<any>(
      `SELECT
         a.ID AS APPLICATION_ID,
         a.STUDENT_ID,
         u.NAME AS STUDENT_NAME,
         u.EMAIL AS STUDENT_EMAIL,
         a.SCORE,
         r.COMPANY_SUMMARY,
         r.STRENGTHS_JSON,
         r.MISSING_SKILLS_JSON
       FROM APPLICATIONS a
       INNER JOIN USERS u ON u.ID = a.STUDENT_ID
       LEFT JOIN AI_ANALYSIS_RESULTS r ON r.APPLICATION_ID = a.ID
       WHERE a.OFFER_ID = :offerId
         AND a.STATUS = 'COMPLETED'
       ORDER BY a.SCORE DESC NULLS LAST, a.CREATED_AT ASC`,
      { offerId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    return Promise.all(
      (result.rows ?? []).map(async (row: any, index: number) => {
        const strengthsJson = await readOracleText(row.STRENGTHS_JSON);
        const missingSkillsJson = await readOracleText(row.MISSING_SKILLS_JSON);
        const companySummary = await readOracleText(row.COMPANY_SUMMARY);

        return {
          rank: index + 1,
          applicationId: row.APPLICATION_ID,
          studentId: row.STUDENT_ID,
          studentName: row.STUDENT_NAME,
          studentEmail: row.STUDENT_EMAIL,
          compatibilityScore: row.SCORE,
          strengths: strengthsJson ? JSON.parse(strengthsJson) : [],
          missingSkills: missingSkillsJson ? JSON.parse(missingSkillsJson) : [],
          companySummary
        };
      })
    );
  }
}

export const applicationService = new ApplicationService();
