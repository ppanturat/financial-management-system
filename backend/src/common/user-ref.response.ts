import { ApiProperty } from '@nestjs/swagger';

/** `{ id, name }` of a user, as in `createdBy` and `approvedBy` (docs/api.md). Shared so Swagger has one schema. */
export class UserRefResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
}
