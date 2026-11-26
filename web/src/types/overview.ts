import type { Meeting } from './meeting.ts';
import type { Task } from './task.ts';

export interface OverviewTask extends Task {
  sourceMeetingTitle: string | null;
}

export interface OverviewResponse {
  counts: {
    meetings: {
      total: number;
      completed: number;
      processing: number;
      failed: number;
    };
    tasks: {
      total: number;
      todo: number;
      inProgress: number;
      completed: number;
      open: number;
      overdue: number;
      myOpen: number;
    };
  };
  upcomingTasks: OverviewTask[];
  myUpcomingTasks: OverviewTask[];
  recentMeetings: Meeting[];
}
