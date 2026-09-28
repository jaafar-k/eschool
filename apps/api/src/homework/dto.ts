import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AssignmentType } from '@prisma/client';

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
  @IsBoolean()
  done!: boolean;

  @IsOptional()
  @IsString()
  studentId?: string;
}
