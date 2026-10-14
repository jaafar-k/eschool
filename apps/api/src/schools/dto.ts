import { IsOptional, IsString, Matches, MinLength } from 'class-validator';

const HEX = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

export class UpdateSchoolBrandingDto {
  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  @Matches(HEX, { message: 'primaryColor must be a hex color like #RRGGBB' })
  primaryColor?: string | null;

  @IsOptional()
  @IsString()
  @Matches(HEX, { message: 'secondaryColor must be a hex color like #RRGGBB' })
  secondaryColor?: string | null;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  code?: string | null;

  @IsOptional()
  @IsString()
  area?: string | null;
}

export class CreateBranchDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  area?: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}

export class SwitchBranchDto {
  @IsString()
  @MinLength(1)
  schoolId!: string;
}
