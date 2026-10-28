import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AssignmentType, GradingMode, QuizQuestionType } from '../prisma/enums.js';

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

  /** Extra quiz attempts after the first (AUTO/MIXED). Default 0. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxRetries?: number;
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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxRetries?: number;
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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(['due', 'title', 'subject', 'type'])
  sort?: 'due' | 'title' | 'subject' | 'type';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  dir?: 'asc' | 'desc';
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

export class QuizOptionInputDto {
  @IsString()
  @MinLength(1)
  label!: string;

  @IsBoolean()
  isCorrect!: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateQuizQuestionDto {
  @IsEnum(QuizQuestionType)
  type!: QuizQuestionType;

  @IsString()
  @MinLength(1)
  prompt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  points?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuizOptionInputDto)
  options!: QuizOptionInputDto[];
}

export class UpdateQuizQuestionDto {
  @IsOptional()
  @IsEnum(QuizQuestionType)
  type?: QuizQuestionType;

  @IsOptional()
  @IsString()
  @MinLength(1)
  prompt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  points?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuizOptionInputDto)
  options?: QuizOptionInputDto[];
}

export class QuizAnswerInputDto {
  @IsString()
  @MinLength(1)
  questionId!: string;

  @IsString()
  @MinLength(1)
  optionId!: string;
}

export class SubmitQuizDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerInputDto)
  answers!: QuizAnswerInputDto[];

  @IsOptional()
  @IsString()
  childId?: string;
}
