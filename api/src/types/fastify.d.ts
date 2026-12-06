import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUser, Role } from '../lib/roles.js';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { email: string; role: Role };
    user: AuthUser;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (...roles: Role[]) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export {};
