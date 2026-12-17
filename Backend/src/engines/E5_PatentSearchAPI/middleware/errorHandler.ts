import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logger } from '../../../shared/utils/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode: number, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
    return;
  }

  // MongoDB / PostgreSQL duplicate key error
  if ((err as any).code === 11000) {
    const field = Object.keys((err as any).keyValue || {})[0] || 'field';
    res.status(409).json({
      success: false,
      message: `A record with this ${field} already exists`,
    });
    return;
  }

  if ((err as any).code === '23505') {
    const detail = String((err as any).detail || '');
    const match = detail.match(/\(([^)]+)\)=/);
    const field = match ? match[1] : ((err as any).constraint || 'field');
    res.status(409).json({
      success: false,
      message: `A record with this ${field} already exists`,
    });
    return;
  }

  logger.error('Unhandled error:', { message: err.message, stack: err.stack, url: req.url });

  res.status(500).json({
    success: false,
    message: 'An unexpected error occurred. Please try again.',
  });
};
