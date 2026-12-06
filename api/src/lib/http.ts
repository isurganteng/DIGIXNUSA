import type { z } from 'zod';
import { AppError } from '../errors.js';

export function validate<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw AppError.validation('Invalid request payload', result.error.issues);
  }
  return result.data;
}

export interface Pagination {
  page: number;
  limit: number;
  offset: number;
}

export function getPagination(input: { page?: number; limit?: number }): Pagination {
  const page = input.page ?? 1;
  const limit = input.limit ?? 20;
  return { page, limit, offset: (page - 1) * limit };
}

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return uuidPattern.test(value);
}
