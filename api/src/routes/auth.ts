import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one } from '../db.js';
import { AppError } from '../errors.js';
import { validate } from '../lib/http.js';
import type { Role } from '../lib/roles.js';
import { config } from '../config.js';

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(200),
});

interface LoginRow {
  user_id: string;
  email: string;
  full_name: string | null;
  role: Role;
  status: string;
  password_ok: boolean;
}

const userPayload = (row: Record<string, unknown>) => ({
  userId: row.user_id,
  email: row.email,
  fullName: row.full_name,
  role: row.role,
  status: row.status,
  emailVerifiedAt: row.email_verified_at,
  createdAt: row.created_at,
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/auth/login',
    {
      schema: {
        tags: ['auth'],
        summary: 'Authenticate a user and return a JWT',
      },
    },
    async (request) => {
      const body = validate(loginSchema, request.body);

      const row = await one<LoginRow>(
        `SELECT user_id, email, full_name, role, status,
                (password_hash IS NOT NULL
                 AND password_hash = crypt($2, password_hash)) AS password_ok
           FROM users
          WHERE lower(email) = lower($1)
            AND deleted_at IS NULL
          LIMIT 1`,
        [body.email, body.password],
      );

      if (!row || !row.password_ok) {
        throw AppError.unauthorized('Invalid email or password');
      }
      if (row.status !== 'ACTIVE') {
        throw AppError.forbidden(`Account is ${row.status.toLowerCase()}`);
      }

      const token = app.jwt.sign(
        { email: row.email, role: row.role },
        { sub: row.user_id, expiresIn: config.JWT_EXPIRES_IN },
      );

      return {
        token,
        tokenType: 'Bearer',
        expiresIn: config.JWT_EXPIRES_IN,
        user: {
          userId: row.user_id,
          email: row.email,
          fullName: row.full_name,
          role: row.role,
          status: row.status,
        },
      };
    },
  );

  app.get(
    '/auth/me',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['auth'],
        summary: 'Current authenticated user',
      },
    },
    async (request) => {
      const row = await one(
        `SELECT user_id, email, full_name, role, status, email_verified_at, created_at
           FROM users
          WHERE user_id = $1 AND deleted_at IS NULL`,
        [request.user.sub],
      );
      if (!row) throw AppError.unauthorized('User no longer exists');
      return userPayload(row);
    },
  );
}
