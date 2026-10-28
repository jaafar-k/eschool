import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}

/** Body token for mobile; admin may omit and send the httpOnly cookie instead. */
export class RefreshDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
