import oracledb from "oracledb";
import { withTransaction } from "../config/oracle";
import { AppError } from "../middlewares/error.middleware";
import { AuthUser, UserRole } from "../types";
import { comparePassword, hashPassword } from "../utils/password";
import { signToken } from "../utils/jwt";
import { userService } from "./user.service";

class AuthService {
  async register(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<{ user: AuthUser; token: string }> {
    const existing = await userService.getByEmail(input.email);
    if (existing) {
      throw new AppError("Email already registered", 409);
    }

    const passwordHash = await hashPassword(input.password);

    const user = await withTransaction<AuthUser>(async (connection) => {
      const result = await connection.execute(
        `INSERT INTO USERS (ID, NAME, EMAIL, PASSWORD_HASH, ROLE, CREATED_AT, UPDATED_AT)
         VALUES (USERS_SEQ.NEXTVAL, :name, :email, :passwordHash, :role, SYSTIMESTAMP, SYSTIMESTAMP)
         RETURNING ID INTO :id`,
        {
          name: input.name,
          email: input.email,
          passwordHash,
          role: input.role,
          id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );

      return {
        id: result.outBinds?.id?.[0] ?? result.outBinds?.id,
        name: input.name,
        email: input.email,
        role: input.role
      };
    });

    return {
      user,
      token: signToken(user)
    };
  }

  async login(email: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const user = await userService.getByEmail(email);
    if (!user) {
      throw new AppError("Invalid credentials", 401);
    }

    const isValid = await comparePassword(password, user.passwordHash);
    if (!isValid) {
      throw new AppError("Invalid credentials", 401);
    }

    const authUser: AuthUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    return {
      user: authUser,
      token: signToken(authUser)
    };
  }
}

export const authService = new AuthService();
