import { ApiProperty } from '@nestjs/swagger';

/** `{ id, name }` of a user, as in `createdBy` and `approvedBy` (docs/api.md). Shared so Swagger has one schema. */
export class UserRefResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
}

/** `{ id, name, email }`: a user ref that also shows the email, as in an activity log `actor`. */
export class UserRefWithEmailResponse extends UserRefResponse {
  @ApiProperty() email: string;
}
