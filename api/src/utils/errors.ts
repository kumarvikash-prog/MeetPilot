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
  public readonly canReplace: boolean;
  public readonly teamName?: string;

  constructor(
    message = 'User is already a member of a team',
    details?: { canReplace?: boolean; teamName?: string },
  ) {
    super(409, 'ALREADY_IN_TEAM', message);
    this.canReplace = details?.canReplace ?? false;
    this.teamName = details?.teamName;
  }
}

export class TeamNotEmptyError extends AppError {
  constructor(message = 'Team is not empty') {
    super(409, 'TEAM_NOT_EMPTY', message);
  }
}

export class ConfirmationMismatchError extends AppError {
  constructor(message = 'Confirmation name does not match') {
    super(400, 'CONFIRMATION_MISMATCH', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(code = 'CONFLICT', message = 'Conflict') {
    super(409, code, message);
  }
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    canReplace?: boolean;
    teamName?: string;
  };
}

export function formatErrorResponse(
  code: string,
  message: string,
  extra?: { canReplace?: boolean; teamName?: string },
): ErrorResponse {
  return {
    error: {
      code,
      message,
      ...(extra || {}),
    },
  };
}
