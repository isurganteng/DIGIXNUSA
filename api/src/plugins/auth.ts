import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../errors.js';
import type { Role } from '../lib/roles.js';

export function registerAuthDecorators(app: FastifyInstance): void {
  app.decorate('authenticate', async function (request: FastifyRequest, _reply: FastifyReply) {
    try {
      await request.jwtVerify();
    } catch {
      throw AppError.unauthorized('Invalid or expired token');
    }
  });

  app.decorate('requireRole', function (...roles: Role[]) {
    return async function (request: FastifyRequest, reply: FastifyReply) {
      try {
        await request.jwtVerify();
      } catch {
        throw AppError.unauthorized('Invalid or expired token');
      }
      if (!roles.includes(request.user.role)) {
        throw AppError.forbidden(
          `This endpoint requires one of the following roles: ${roles.join(', ')}`,
        );
      }
    };
  });
}
