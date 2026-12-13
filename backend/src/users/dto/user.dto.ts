import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserResponse } from '../../auth/dto/auth-response.dto.js';
import { DocListQueryDto } from '../../common/index.js';
import { Role } from '../../generated/prisma/client.js';

export const PASSWORD_MIN = 8;
/** bcrypt ignores anything past 72 bytes. */
export const PASSWORD_MAX = 72;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;
const trimLower = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** `?page=1&pageSize=20&search=` (search on name or email). No status filter. */
export class ListUsersQueryDto extends OmitType(DocListQueryDto, [
  'status',
] as const) {}

export class CreateUserDto {
  @ApiProperty({ maxLength: 100, example: 'Malee Srisuk' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    maxLength: 254,
    description: 'Stored lowercased',
    example: 'malee@sample.example',
  })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({
    minLength: PASSWORD_MIN,
    maxLength: PASSWORD_MAX,
    example: 'Sample-Pass-123',
  })
  @IsString()
  @MinLength(PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  password: string;

  @ApiProperty({ enum: Role, example: 'USER' })
  @IsEnum(Role)
  role: Role;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ maxLength: 100, example: 'Malee Srisuk' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    maxLength: 254,
    description: 'Stored lowercased',
    example: 'malee@sample.example',
  })
  @IsOptional()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({
    enum: Role,
    description:
      'An admin cannot change their own role (400). A change revokes all refresh tokens.',
    example: 'ADMIN',
  })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({
    description:
      'An admin cannot deactivate themselves (400). false revokes all refresh tokens.',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    minLength: PASSWORD_MIN,
    maxLength: PASSWORD_MAX,
    description: 'Revokes all refresh tokens',
    example: 'New-Pass-456',
  })
  @IsOptional()
  @IsString()
  @MinLength(PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  password?: string;
}

/** Swagger shape of GET /users. */
export class UserListResponse {
  @ApiProperty({ type: [UserResponse] }) data: UserResponse[];
  @ApiProperty({ example: 42 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 20 }) pageSize: number;
}
