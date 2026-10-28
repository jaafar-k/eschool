import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AttachmentTargetType } from '../prisma/enums.js';

export class ListAttachmentsDto {
  @IsEnum(AttachmentTargetType)
  targetType!: AttachmentTargetType;

  @IsString()
  @MinLength(1)
  targetId!: string;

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
}

export class UploadAttachmentDto {
  @IsEnum(AttachmentTargetType)
  targetType!: AttachmentTargetType;

  /** Required except when targetType=SUBMISSION and assignmentId is provided. */
  @IsOptional()
  @IsString()
  targetId?: string;

  /** For student submission uploads: upserts AssignmentCompletion then attaches. */
  @IsOptional()
  @IsString()
  assignmentId?: string;

  /** Parent/teacher marking a specific student's submission. */
  @IsOptional()
  @IsString()
  studentId?: string;
}
