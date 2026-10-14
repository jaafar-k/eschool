import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SendMessageDto {
  @IsString()
  recipientId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;
}

/** Cursor page for conversation messages (newest page by default). */
export class ListMessagesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  /** ISO createdAt - load messages older than this cursor. */
  @IsOptional()
  @IsString()
  before?: string;
}

export class MessageModerationQueryDto {
  /** Search body / sender / peer name / email */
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
  @Max(200)
  take?: number;
}

export class SetMessageVisibilityDto {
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
