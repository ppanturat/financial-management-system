import { ApiProperty } from '@nestjs/swagger';

/** Swagger shapes only; matches docs/api.md. */
export class UserResponse {
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' }) id: string;
  @ApiProperty({ example: 'Somchai Jaidee' }) name: string;
  @ApiProperty({ example: 'somchai@sample.example' }) email: string;
  @ApiProperty({ enum: ['ADMIN', 'USER'] }) role: 'ADMIN' | 'USER';
  @ApiProperty({ example: true }) isActive: boolean;
  @ApiProperty({ example: false }) lineLinked: boolean;
}

export class AuthResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken: string;
  @ApiProperty({ type: UserResponse }) user: UserResponse;
}
