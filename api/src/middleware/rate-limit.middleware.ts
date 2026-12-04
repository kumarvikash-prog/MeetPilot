import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { formatErrorResponse } from '../utils/errors.js';

const isTest = config.NODE_ENV === 'test';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  handler: (_req, res) => {
    res.status(429).json(
      formatErrorResponse('RATE_LIMIT_EXCEEDED', 'Too many attempts, please try again later.'),
    );
  },
});

export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  handler: (_req, res) => {
    res.status(429).json(
      formatErrorResponse('RATE_LIMIT_EXCEEDED', 'Too many refresh requests, please try again later.'),
    );
  },
});

export const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  handler: (_req, res) => {
    res.status(429).json(
      formatErrorResponse('RATE_LIMIT_EXCEEDED', 'Too many upload attempts, please try again later.'),
    );
  },
});

export const askLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  handler: (_req, res) => {
    res.status(429).json(
      formatErrorResponse('RATE_LIMIT_EXCEEDED', 'Too many Ask requests, please try again later.'),
    );
  },
});
