import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateGradeDto {
  @IsString()
  classId!: string;

  @IsString()
  studentId!: string;

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  score?: number;

  @IsOptional()
  @IsString()
  letter?: string;

  @IsOptional()
  @IsDateString()
  datedAt?: string;

  @IsOptional()
  @IsString()
  courseId?: string;

  @IsOptional()
  @IsString()
  semesterId?: string;
}

export class UpdateGradeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  subject?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  score?: number | null;

  @IsOptional()
  @IsString()
  letter?: string | null;

  @IsOptional()
  @IsDateString()
  datedAt?: string;

  @IsOptional()
  @IsString()
  courseId?: string | null;

  @IsOptional()
  @IsString()
  semesterId?: string | null;
}

export class GradeQueryDto {
  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  childId?: string;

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

  /** Case-insensitive subject / letter filter. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Paginated student directory for the grades list. */
export class ListGradeStudentsQueryDto {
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
  @IsIn(['name', 'email'])
  sort?: 'name' | 'email';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  dir?: 'asc' | 'desc';
}

export class StudentSheetQueryDto {
  @IsOptional()
  @IsString()
  classId?: string;
}
