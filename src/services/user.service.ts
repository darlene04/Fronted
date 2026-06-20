import oracledb from "oracledb";
import { executeQuery } from "../config/oracle";
import { UserRecord } from "../types";

function mapUser(row: any): UserRecord {
  return {
    id: row.ID,
    name: row.NAME,
    email: row.EMAIL,
    passwordHash: row.PASSWORD_HASH,
    role: row.ROLE,
    createdAt: row.CREATED_AT,
    updatedAt: row.UPDATED_AT
  };
}

class UserService {
  async getByEmail(email: string): Promise<UserRecord | null> {
    const result = await executeQuery<any>(
      `SELECT ID, NAME, EMAIL, PASSWORD_HASH, ROLE, CREATED_AT, UPDATED_AT
       FROM USERS
       WHERE EMAIL = :email`,
      { email },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = result.rows?.[0];
    return row ? mapUser(row) : null;
  }

  async getById(id: number): Promise<UserRecord | null> {
    const result = await executeQuery<any>(
      `SELECT ID, NAME, EMAIL, PASSWORD_HASH, ROLE, CREATED_AT, UPDATED_AT
       FROM USERS
       WHERE ID = :id`,
      { id },
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const row = result.rows?.[0];
    return row ? mapUser(row) : null;
  }
}

export const userService = new UserService();
