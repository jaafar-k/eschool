import { ScheduleSessionKind } from '../prisma/enums.js';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export class CreateSessionDto {
  @IsString()
  classId!: string;

  /** Defaults to LESSON. */
  @IsOptional()
  @IsEnum(ScheduleSessionKind)
  kind?: ScheduleSessionKind;

  @IsOptional()
  @IsString()
  courseId?: string;

  /** Lesson title or break name. */
  @IsString()
  @MinLength(1)
  title!: string;

  /** Required for lessons; ignored for breaks. */
  @ValidateIf((o: CreateSessionDto) => o.kind !== ScheduleSessionKind.BREAK)
  @IsString()
  @MinLength(1)
  subject?: string;

  @IsOptional()
  @IsString()
  room?: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;
}

export class UpdateSessionDto {
  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsEnum(ScheduleSessionKind)
  kind?: ScheduleSessionKind;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  courseId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  /** Empty allowed only when the resulting session is a BREAK (checked in service). */
  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  room?: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class ScheduleQueryDto {
  @IsOptional()
  @IsIn(['week', 'month', 'day'])
  range?: 'week' | 'month' | 'day';

  /** YYYY-MM-DD - fetch a single calendar day */
  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsString()
  childId?: string;

  /** Filter by section (ClassRoom id) */
  @IsOptional()
  @IsString()
  classId?: string;

  /** Filter by main class (ClassGroup id) - all its sections */
  @IsOptional()
  @IsString()
  classGroupId?: string;

  /**
   * Sessions for a specific teacher (courses they teach + unassigned
   * slots on classes they own/teach in). Admins may pass any school
   * teacher; teachers may only pass their own id (or use myCourses).
   */
  @IsOptional()
  @IsString()
  teacherId?: string;

  /** Teachers: only sessions for courses they teach.
   *  Omit with no classId → treated as true (own sessions default).
   *  Set false / pass classId → full section timetable. */
  @IsOptional()
  @IsIn(['true', 'false', '1', '0'])
  myCourses?: string;

  /** Session kinds to return; defaults to LESSON for backward compatibility. */
  @IsOptional()
  @IsIn(['LESSON', 'BREAK', 'all'])
  kind?: 'LESSON' | 'BREAK' | 'all';

  /** Row page within the date window (calendar still date-scoped). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class HolidayQueryDto {
  /** YYYY-MM-DD inclusive */
  @Matches(YMD)
  from!: string;

  /** YYYY-MM-DD inclusive */
  @Matches(YMD)
  to!: string;

  /** Include holidays for this section in addition to school-wide ones. */
  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  childId?: string;
}

export class CreateHolidayDto {
  /** YYYY-MM-DD */
  @Matches(YMD)
  date!: string;

  @IsString()
  @MinLength(1)
  name!: string;

  /** Omit or null for a school-wide holiday. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  classId?: string | null;
}

export class UpdateHolidayDto {
  @IsOptional()
  @Matches(YMD)
  date?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  classId?: string | null;
}
