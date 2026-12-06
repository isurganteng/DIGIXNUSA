import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import { validate } from '../lib/http.js';
import type { Role } from '../lib/roles.js';
import { config } from '../config.js';
import { enqueueNotification, notificationTemplates } from '../lib/notifications.js';

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(200),
});

const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(200),
  fullName: z.string().trim().min(2).max(150),
  phoneNumber: z
    .string()
    .regex(/^\+[1-9][0-9]{7,14}$/, 'Gunakan format E.164, contoh +6281234567890')
    .nullish(),
  marketingOptIn: z.boolean().default(false),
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

  app.post(
    '/auth/register',
    {
      schema: {
        tags: ['auth'],
        summary: 'Register a visitor account and return a JWT',
      },
    },
    async (request) => {
      const body = validate(registerSchema, request.body);

      const created = await withTransaction(async (client) => {
        const inserted = await client.query<{
          user_id: string;
          email: string;
          full_name: string | null;
          role: Role;
          status: string;
        }>(
          `INSERT INTO users (email, password_hash, full_name, role, status)
           VALUES ($1, crypt($2, gen_salt('bf')), $3, 'VISITOR', 'ACTIVE')
           RETURNING user_id, email, full_name, role, status`,
          [body.email, body.password, body.fullName],
        );
        const user = inserted.rows[0]!;

        await client.query(
          `INSERT INTO visitor_profiles (user_id, phone_number, display_name)
           VALUES ($1, $2, $3)`,
          [user.user_id, body.phoneNumber ?? null, body.fullName],
        );

        if (body.marketingOptIn) {
          await client.query(
            `INSERT INTO marketing_consents
                (user_id, channel, consent_status, consent_text_version, source)
             VALUES ($1, 'WHATSAPP', 'GRANTED', '2026-12-v1', 'registration')`,
            [user.user_id],
          );
        }

        return user;
      });

      const token = app.jwt.sign(
        { email: created.email, role: created.role },
        { sub: created.user_id, expiresIn: config.JWT_EXPIRES_IN },
      );

      const welcome = notificationTemplates.welcome(created.full_name ?? created.email);
      await enqueueNotification({
        channel: 'EMAIL',
        recipient: created.email,
        template: 'welcome',
        subject: welcome.subject,
        body: welcome.body,
      }).catch((error) => {
        request.log.error({ err: error }, 'Failed to enqueue welcome notification');
      });

      return {
        token,
        tokenType: 'Bearer',
        expiresIn: config.JWT_EXPIRES_IN,
        user: {
          userId: created.user_id,
          email: created.email,
          fullName: created.full_name,
          role: created.role,
          status: created.status,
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
