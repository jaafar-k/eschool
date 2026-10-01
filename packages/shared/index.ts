export type Role = 'ADMIN' | 'ORG_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';
export type AssignmentType = 'HOMEWORK' | 'TEST';

export type FocusFeed = {
  tomorrow: AssignmentSummary[];
  thisWeek: AssignmentSummary[];
  upcomingTests: AssignmentSummary[];
};

export type AssignmentSummary = {
  id: string;
  type: AssignmentType;
  title: string;
  subject: string;
  dueAt: string;
  done?: boolean;
};
