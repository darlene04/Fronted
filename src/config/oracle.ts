import oracledb from "oracledb";
import { env } from "./env";

let initialized = false;

export async function initOracle(): Promise<void> {
  if (initialized) {
    return;
  }

  oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

  await oracledb.createPool({
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    connectString: env.DB_CONNECTION_STRING,
    poolMin: env.DB_POOL_MIN,
    poolMax: env.DB_POOL_MAX,
    poolIncrement: env.DB_POOL_INCREMENT
  });

  initialized = true;
}

export async function getConnection(): Promise<any> {
  await initOracle();
  return oracledb.getConnection();
}

export async function executeQuery<T>(
  sql: string,
  binds: Record<string, unknown> = {},
  options: any = {}
): Promise<any> {
  const connection = await getConnection();

  try {
    return await connection.execute(sql, binds, {
      autoCommit: false,
      ...options
    });
  } finally {
    await connection.close();
  }
}

export async function withTransaction<T>(callback: (connection: any) => Promise<T>): Promise<T> {
  const connection = await getConnection();

  try {
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.close();
  }
}
