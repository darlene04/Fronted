import oracledb from "oracledb";
import { withTransaction, executeQuery } from "../config/oracle";
import { AppError } from "../middlewares/error.middleware";
import { JobOfferRecord, OfferStatus, UserRole } from "../types";
import { readOracleText } from "../utils/oracle";

async function mapOffer(row: any): Promise<JobOfferRecord> {
  return {
    id: row.ID,
    companyId: row.COMPANY_ID,
    title: row.TITLE,
    descriptionText: await readOracleText(row.DESCRIPTION_TEXT),
    fileUrl: row.FILE_URL,
    status: row.STATUS,
    createdAt: row.CREATED_AT,
    updatedAt: row.UPDATED_AT
  };
}

class OfferService {
  async create(input: {
    companyId: number;
    title: string;
    descriptionText?: string | null;
    fileUrl?: string | null;
    status?: OfferStatus;
  }): Promise<{ id: number }> {
    return withTransaction(async (connection) => {
      const result = await connection.execute(
        `INSERT INTO JOB_OFFERS (
          ID, COMPANY_ID, TITLE, DESCRIPTION_TEXT, FILE_URL, STATUS, CREATED_AT, UPDATED_AT
        ) VALUES (
          JOB_OFFERS_SEQ.NEXTVAL, :companyId, :title, :descriptionText, :fileUrl, :status, SYSTIMESTAMP, SYSTIMESTAMP
        ) RETURNING ID INTO :id`,
        {
          companyId: input.companyId,
          title: input.title,
          descriptionText: input.descriptionText ?? null,
          fileUrl: input.fileUrl ?? null,
          status: input.status ?? "OPEN",
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      return { id: result.outBinds?.id?.[0] ?? result.outBinds?.id };
    });
  }

  async listForUser(userId: number, role: UserRole): Promise<JobOfferRecord[]> {
    const whereClause =
      role === "COMPANY"
        ? "WHERE COMPANY_ID = :userId"
        : `WHERE (
             (STATUS = 'OPEN' AND COMPANY_ID IN (SELECT ID FROM USERS WHERE ROLE = 'COMPANY'))
             OR COMPANY_ID = :userId
           )`;
    const binds = { userId };

    const result = await executeQuery<any>(
      `SELECT ID, COMPANY_ID, TITLE, DESCRIPTION_TEXT, FILE_URL, STATUS, CREATED_AT, UPDATED_AT
       FROM JOB_OFFERS
       ${whereClause}
       ORDER BY CREATED_AT DESC`,
      binds,
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    return Promise.all((result.rows ?? []).map(mapOffer));
  }

  async getById(offerId: number): Promise<JobOfferRecord | null> {
    const result = await executeQuery<any>(
      `SELECT ID, COMPANY_ID, TITLE, DESCRIPTION_TEXT, FILE_URL, STATUS, CREATED_AT, UPDATED_AT
       FROM JOB_OFFERS
       WHERE ID = :offerId`,
      { offerId },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = result.rows?.[0];
    return row ? mapOffer(row) : null;
  }

  async assertCompanyOwnership(offerId: number, companyId: number): Promise<JobOfferRecord> {
    const offer = await this.getById(offerId);
    if (!offer) {
      throw new AppError("Offer not found", 404);
    }
    if (offer.companyId !== companyId) {
      throw new AppError("Forbidden", 403);
    }
    return offer;
  }
}

export const offerService = new OfferService();
