import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { ValidationError } from '../utils/errors.js';

interface ValidationTargets {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validateRequest(targets: ValidationTargets) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (targets.body) {
        const parsed = targets.body.safeParse(req.body);
        if (!parsed.success) {
          throw new ValidationError(
            'Invalid request body',
            parsed.error.issues.map((issue) => ({
              field: issue.path.join('.'),
              message: issue.message,
              code: issue.code,
            }))
          );
        }
        req.body = parsed.data;
      }

      if (targets.query) {
        const parsed = targets.query.safeParse(req.query);
        if (!parsed.success) {
          throw new ValidationError(
            'Invalid query parameters',
            parsed.error.issues.map((issue) => ({
              field: issue.path.join('.'),
              message: issue.message,
              code: issue.code,
            }))
          );
        }
        req.query = parsed.data as Request['query'];
      }

      if (targets.params) {
        const parsed = targets.params.safeParse(req.params);
        if (!parsed.success) {
          throw new ValidationError(
            'Invalid route parameters',
            parsed.error.issues.map((issue) => ({
              field: issue.path.join('.'),
              message: issue.message,
              code: issue.code,
            }))
          );
        }
        req.params = parsed.data as Request['params'];
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
