import { ApiProperty } from '@nestjs/swagger';

/** `{ id, name }` of a user, as in `createdBy` and `approvedBy` (docs/api.md). Shared so Swagger has one schema. */
export class UserRefResponse {
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' }) id: string;
  @ApiProperty({ example: 'Somchai Jaidee' }) name: string;
}

/** `{ id, name, email }`: a user ref that also shows the email, as in an activity log `actor`. */
export class UserRefWithEmailResponse extends UserRefResponse {
  @ApiProperty({ example: 'somchai@sample.example' }) email: string;
}
