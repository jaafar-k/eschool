import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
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
