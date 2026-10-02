import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AssignmentType, GradingMode } from '@prisma/client';

export class CreateAssignmentDto {
  @IsEnum(AssignmentType)
  type!: AssignmentType;

  @IsString()
  @MinLength(1)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsString()
  classId!: string;

  @IsDateString()
  dueAt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedMinutes?: number;

  @IsOptional()
  @IsEnum(GradingMode)
  gradingMode?: GradingMode;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxScore?: number | null;
}

export class UpdateAssignmentDto {
  @IsOptional()
  @IsEnum(AssignmentType)
  type?: AssignmentType;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedMinutes?: number | null;

  @IsOptional()
  @IsEnum(GradingMode)
  gradingMode?: GradingMode;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxScore?: number | null;
}

export class CreateStepDto {
  @IsString()
  @MinLength(1)
  body!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateStepDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  body?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class AssignmentQueryDto {
  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsEnum(AssignmentType)
  type?: AssignmentType;

  @IsOptional()
  @IsString()
  childId?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  courseId?: string;

  /** Filter by main class / grade (all sections). */
  @IsOptional()
  @IsString()
  classGroupId?: string;

  /** all | done | undone */
  @IsOptional()
  @IsIn(['all', 'done', 'undone'])
  status?: 'all' | 'done' | 'undone';

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  /** upcoming = dueAt >= start of today (query string "true") */
  @IsOptional()
  @IsIn(['true', 'false', '1', '0'])
  upcoming?: string;

  /** Teachers: only assignments they created */
  @IsOptional()
  @IsIn(['true', 'false', '1', '0'])
  mine?: string;
}

export class FocusQueryDto {
  @IsOptional()
  @IsString()
  childId?: string;
}

export class CompletionDto {
  @IsOptional()
  @IsBoolean()
  done?: boolean;

  /** Free-text answer / notes (optional). */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  submissionText?: string | null;

  @IsOptional()
  @IsString()
  studentId?: string;
}

/** Teacher/admin score + feedback for MANUAL (or MIXED) grading. */
export class GradeCompletionDto {
  @IsString()
  @MinLength(1)
  studentId!: string;

  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  score!: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  feedback?: string | null;
}
