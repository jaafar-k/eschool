import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateSessionDto {
  @IsString()
  classId!: string;

  @IsOptional()
  @IsString()
  courseId?: string;

  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsOptional()
  @IsString()
  room?: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;
}

export class ScheduleQueryDto {
  @IsOptional()
  @IsIn(['week', 'month', 'day'])
  range?: 'week' | 'month' | 'day';

  /** YYYY-MM-DD — fetch a single calendar day */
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

  @IsOptional()
  @IsString()
  classId?: string;

  /** Teachers: only sessions for courses they teach */
  @IsOptional()
  @IsIn(['true', 'false', '1', '0'])
  myCourses?: string;
}
