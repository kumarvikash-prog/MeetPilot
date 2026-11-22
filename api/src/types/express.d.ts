declare global {
  namespace Express {
    interface Request {
      userId?: string;
      teamId?: string;
      teamRole?: 'owner' | 'member';
    }
  }
}

export {};
