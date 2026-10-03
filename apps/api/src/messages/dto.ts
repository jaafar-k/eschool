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
