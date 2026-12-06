import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { pool } from './db.js';
import { AppError } from './errors.js';
import { registerAuthDecorators } from './plugins/auth.js';
import { authRoutes } from './routes/auth.js';
import { catalogRoutes } from './routes/catalog.js';
import { merchantStoreRoutes } from './routes/merchant-stores.js';
import { merchantProductRoutes } from './routes/merchant-products.js';
import { adminRoutes } from './routes/admin.js';
import { uploadRoutes } from './routes/uploads.js';
import { visitorRoutes } from './routes/visitor.js';

function pgErrorToAppError(error: { code?: string; constraint?: string; detail?: string }): AppError | null {
  switch (error.code) {
    case '23505':
      return AppError.conflict('A record with the same unique value already exists', {
        constraint: error.constraint,
        detail: error.detail,
      });
    case '23503':
      return AppError.conflict('The operation references a record that does not exist or is still in use', {
        constraint: error.constraint,
        detail: error.detail,
      });
    case '23514':
    case '23502':
    case '22001':
    case 'P0001':
      return AppError.validation('The data violates a database business rule', {
        constraint: error.constraint,
        detail: error.detail,
      });
    default:
      return null;
  }
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: config.LOG_LEVEL,
            transport:
              config.NODE_ENV === 'development'
                ? { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
                : undefined,
          },
    trustProxy: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  await app.register(cors, {
    origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN.split(',').map((v) => v.trim()),
  });
  await app.register(jwt, {
    secret: config.JWT_SECRET,
    sign: { algorithm: 'HS256' },
  });
  await app.register(rateLimit, {
    max: config.NODE_ENV === 'test' ? 10_000 : 300,
    timeWindow: '1 minute',
  });

  await mkdir(config.UPLOAD_DIR, { recursive: true });
  await app.register(multipart, {
    limits: {
      fileSize: config.MAX_UPLOAD_MB * 1024 * 1024,
      files: 1,
    },
  });
  await app.register(fastifyStatic, {
    root: path.resolve(config.UPLOAD_DIR),
    prefix: '/uploads/',
    cacheControl: true,
    maxAge: '30d',
    immutable: true,
    decorateReply: false,
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'DIGIXNUSA Digital Catalog API',
        description:
          'API katalog digital DIGIXNUSA v1.2: auth, katalog publik, produk & harga merchant, routing kanal pemesanan, dan admin.',
        version: '1.2.0',
      },
      servers: [{ url: '/', description: 'Current server' }],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
      tags: [
        { name: 'auth', description: 'Authentication' },
        { name: 'catalog', description: 'Public catalog' },
        { name: 'merchant', description: 'Merchant operations' },
        { name: 'admin', description: 'Administration' },
      ],
    },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  registerAuthDecorators(app);

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: 'NOT_FOUND',
      message: `Route ${request.method} ${request.url} not found`,
    });
  });

  app.setErrorHandler((error, request, reply) => {
    const err = error as {
      message?: string;
      statusCode?: number;
      validation?: unknown;
      code?: string;
      constraint?: string;
      detail?: string;
    };

    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      });
    }

    const pgError = pgErrorToAppError(err);
    if (pgError) {
      return reply.code(pgError.statusCode).send({
        error: pgError.code,
        message: pgError.message,
        ...(pgError.details ? { details: pgError.details } : {}),
      });
    }

    if (err.validation) {
      return reply.code(400).send({
        error: 'BAD_REQUEST',
        message: err.message,
      });
    }

    if (err.statusCode && err.statusCode < 500) {
      return reply.code(err.statusCode).send({
        error: 'REQUEST_ERROR',
        message: err.message,
      });
    }

    request.log.error({ err: error }, 'Unhandled error');
    return reply.code(500).send({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  });

  app.get('/health', { schema: { tags: ['auth'], summary: 'Health check' } }, async () => {
    const result = await pool.query<{ now: string }>('SELECT now() AS now');
    return {
      status: 'ok',
      service: 'digixnusa-api',
      version: '1.2.0',
      databaseTime: result.rows[0]?.now,
    };
  });

  await app.register(authRoutes);
  await app.register(catalogRoutes, { prefix: '/api/v1' });
  await app.register(merchantStoreRoutes, { prefix: '/api/v1' });
  await app.register(merchantProductRoutes, { prefix: '/api/v1' });
  await app.register(adminRoutes, { prefix: '/api/v1' });
  await app.register(uploadRoutes, { prefix: '/api/v1' });
  await app.register(visitorRoutes, { prefix: '/api/v1' });

  return app;
}
