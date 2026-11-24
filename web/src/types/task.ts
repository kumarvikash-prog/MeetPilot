export type TaskStatus = 'todo' | 'in_progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskUser {
  id: string;
  displayName: string;
  email: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  sourceActionItemId: string | null;
  sourceMeetingId: string | null;
  title: string;
  description: string | null;
  assigneeUserId: string;
  creatorUserId: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  assignee?: TaskUser;
  creator?: TaskUser;
}

export interface TaskListQuery {
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee?: string;
  limit?: number;
  offset?: number;
}

export interface TaskListResponse {
  tasks: Task[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  assigneeUserId: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  assigneeUserId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

