import { ApiProperty } from '@nestjs/swagger';

/** Swagger shapes only; matches docs/api.md. */
export class UserResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() email: string;
  @ApiProperty({ enum: ['ADMIN', 'USER'] }) role: 'ADMIN' | 'USER';
  @ApiProperty() isActive: boolean;
  @ApiProperty() lineLinked: boolean;
}

export class AuthResponseDto {
  @ApiProperty() accessToken: string;
  @ApiProperty({ type: UserResponse }) user: UserResponse;
}
