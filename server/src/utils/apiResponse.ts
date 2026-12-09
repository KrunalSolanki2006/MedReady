import type { Response } from 'express';
import type {
  ApiErrorDetail,
  ApiErrorResponse,
  ApiSuccessResponse,
  PaginationMeta,
} from '@medrelay/shared';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  pagination?: PaginationMeta
): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: {
      ...(pagination ? { pagination } : {}),
      requestId: res.locals.requestId as string | undefined,
      timestamp: new Date().toISOString(),
    },
  };
  return res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: ApiErrorDetail[]
): Response {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
      requestId: res.locals.requestId as string | undefined,
      timestamp: new Date().toISOString(),
    },
  };
  return res.status(statusCode).json(payload);
}
