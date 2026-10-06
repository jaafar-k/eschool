export type Role = 'ADMIN' | 'ORG_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';
export type AssignmentType = 'HOMEWORK' | 'TEST';

export type FocusBucket = {
  homework: AssignmentSummary[];
  tests: AssignmentSummary[];
};

/** Home focus feed: swipe Due Tomorrow ↔ This Week. */
export type FocusFeed = {
  tomorrow: FocusBucket;
  thisWeek: FocusBucket;
};

export type AssignmentSummary = {
  id: string;
  type: AssignmentType;
  title: string;
  subject: string;
  dueAt: string;
  done?: boolean;
};
