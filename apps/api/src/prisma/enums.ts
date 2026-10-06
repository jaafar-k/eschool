/** App-side enums — Prisma 8 SQLite has no runtime enum exports like @prisma/client. */

export const Role = {
  ADMIN: 'ADMIN',
  ORG_ADMIN: 'ORG_ADMIN',
  TEACHER: 'TEACHER',
  PARENT: 'PARENT',
  STUDENT: 'STUDENT',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const AttendanceStatus = {
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
  LATE: 'LATE',
  EXCUSED: 'EXCUSED',
} as const;
export type AttendanceStatus =
  (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export const AssignmentType = {
  HOMEWORK: 'HOMEWORK',
  TEST: 'TEST',
} as const;
export type AssignmentType =
  (typeof AssignmentType)[keyof typeof AssignmentType];

export const GradingMode = {
  NONE: 'NONE',
  MANUAL: 'MANUAL',
  AUTO: 'AUTO',
  MIXED: 'MIXED',
} as const;
export type GradingMode = (typeof GradingMode)[keyof typeof GradingMode];

export const QuizQuestionType = {
  MC: 'MC',
  TRUE_FALSE: 'TRUE_FALSE',
} as const;
export type QuizQuestionType =
  (typeof QuizQuestionType)[keyof typeof QuizQuestionType];

export const AttachmentTargetType = {
  LESSON: 'LESSON',
  ASSIGNMENT: 'ASSIGNMENT',
  SUBMISSION: 'SUBMISSION',
  STEP: 'STEP',
} as const;
export type AttachmentTargetType =
  (typeof AttachmentTargetType)[keyof typeof AttachmentTargetType];

export const CommentTargetType = {
  LESSON: 'LESSON',
  CHAPTER: 'CHAPTER',
  ASSIGNMENT: 'ASSIGNMENT',
} as const;
export type CommentTargetType =
  (typeof CommentTargetType)[keyof typeof CommentTargetType];

export const ScheduleSessionKind = {
  LESSON: 'LESSON',
  BREAK: 'BREAK',
} as const;
export type ScheduleSessionKind =
  (typeof ScheduleSessionKind)[keyof typeof ScheduleSessionKind];
