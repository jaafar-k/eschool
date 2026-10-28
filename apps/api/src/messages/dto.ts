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

/** Paginated eligible messaging contacts (never unbounded). */
export class ListContactsQueryDto {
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

  /** Case-insensitive name / email filter. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Paginated conversation inbox. */
export class ListConversationsQueryDto {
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

  /** Case-insensitive peer name / email filter. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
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
