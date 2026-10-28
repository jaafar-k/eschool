import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CommentTargetType } from '../prisma/enums.js';

export class ListCommentsDto {
  @IsEnum(CommentTargetType)
  targetType!: CommentTargetType;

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

export class CreateCommentDto {
  @IsEnum(CommentTargetType)
  targetType!: CommentTargetType;

  @IsString()
  @MinLength(1)
  targetId!: string;

  @IsString()
  @MinLength(1)
  body!: string;
}

export class UpdateCommentDto {
  @IsString()
  @MinLength(1)
  body!: string;
}

export class ModerationQueryDto {
  @IsOptional()
  @IsEnum(CommentTargetType)
  targetType?: CommentTargetType;

  /** Search body / author name / email */
  @IsOptional()
  @IsString()
  q?: string;

  /** all | visible | hidden */
  @IsOptional()
  @IsString()
  visibility?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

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

  /** @deprecated Prefer `limit`. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  take?: number;
}

export class SetCommentVisibilityDto {
  @IsBoolean()
  hidden!: boolean;
}

export class UpsertBlockedWordDto {
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  lang!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  word!: string;
}
