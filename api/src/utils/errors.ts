export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHENTICATED', message);
  }
}

export class TokenExpiredError extends AppError {
  constructor(message = 'Access token has expired') {
    super(401, 'TOKEN_EXPIRED', message);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, 'VALIDATION_ERROR', message);
  }
}

export class EmailAlreadyExistsError extends AppError {
  constructor(message = 'Email is already registered') {
    super(409, 'EMAIL_ALREADY_EXISTS', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(403, 'FORBIDDEN', message);
  }
}

export class NoTeamError extends AppError {
  constructor(message = 'User does not belong to any team') {
    super(403, 'NO_TEAM', message);
  }
}

export class AlreadyInTeamError extends AppError {
  constructor(message = 'User is already a member of a team') {
    super(409, 'ALREADY_IN_TEAM', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

export function formatErrorResponse(code: string, message: string): ErrorResponse {
  return {
    error: {
      code,
      message,
    },
  };
}
