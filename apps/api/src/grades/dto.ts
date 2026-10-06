import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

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
}

export class StudentSheetQueryDto {
  @IsOptional()
  @IsString()
  classId?: string;
}
