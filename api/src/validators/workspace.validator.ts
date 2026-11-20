import { z } from 'zod';

export const createWorkspaceSchema = z.object({
  name: z
    .string({ required_error: 'Workspace name is required' })
    .trim()
    .min(1, 'Workspace name cannot be empty')
    .max(100, 'Workspace name cannot exceed 100 characters'),
});

export const renameWorkspaceSchema = z.object({
  name: z
    .string({ required_error: 'Workspace name is required' })
    .trim()
    .min(1, 'Workspace name cannot be empty')
    .max(100, 'Workspace name cannot exceed 100 characters'),
});

export const createTeamSchema = z.object({
  name: z
    .string({ required_error: 'Team name is required' })
    .trim()
    .min(1, 'Team name cannot be empty')
    .max(100, 'Team name cannot exceed 100 characters'),
});

export const renameTeamSchema = z.object({
  name: z
    .string({ required_error: 'Team name is required' })
    .trim()
    .min(1, 'Team name cannot be empty')
    .max(100, 'Team name cannot exceed 100 characters'),
});

export const acceptInvitationSchema = z.object({
  token: z
    .string({ required_error: 'Invitation token is required' })
    .trim()
    .min(1, 'Invitation token cannot be empty'),
  replaceEmptyTeam: z.boolean().optional(),
  confirmName: z.string().trim().optional(),
});

export const deleteTeamSchema = z.object({
  confirmName: z
    .string({ required_error: 'Team name confirmation is required' })
    .trim()
    .min(1, 'Team name confirmation cannot be empty'),
});

export const transferOwnershipSchema = z.object({
  newOwnerUserId: z
    .string({ required_error: 'New owner user ID is required' })
    .uuid('Valid user ID is required'),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type RenameWorkspaceInput = z.infer<typeof renameWorkspaceSchema>;
export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type RenameTeamInput = z.infer<typeof renameTeamSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type DeleteTeamInput = z.infer<typeof deleteTeamSchema>;
export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>;
