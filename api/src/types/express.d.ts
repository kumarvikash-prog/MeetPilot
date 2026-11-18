declare global {
  namespace Express {
    interface Request {
      userId?: string;
      workspaceId?: string;
      workspaceRole?: 'owner' | 'member';
    }
  }
}

export {};
