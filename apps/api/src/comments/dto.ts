import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { CommentTargetType } from '@prisma/client';

export class ListCommentsDto {
  @IsEnum(CommentTargetType)
  targetType!: CommentTargetType;

  @IsString()
  @MinLength(1)
  targetId!: string;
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
