import { IsOptional, IsString, Matches } from 'class-validator';

const HEX = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

export class UpdateSchoolBrandingDto {
  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  @Matches(HEX, { message: 'primaryColor must be hex like #1A6B7A' })
  primaryColor?: string | null;

  @IsOptional()
  @IsString()
  @Matches(HEX, { message: 'secondaryColor must be hex like #E07A5F' })
  secondaryColor?: string | null;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}
