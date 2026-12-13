import { ApiProperty } from '@nestjs/swagger';

/**
 * The body of every 4xx and 5xx answer, as Nest's exception filter writes it (docs/api.md).
 * Only for Swagger: `createSwaggerDocument` attaches it to every error response.
 */
export class ErrorResponse {
  @ApiProperty({ description: 'The HTTP status code', example: 409 })
  statusCode: number;

  @ApiProperty({
    description:
      'What went wrong. A list of texts when validation failed (one per problem).',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'A APPROVED document cannot be changed; only DRAFT or REJECTED',
  })
  message: string | string[];

  @ApiProperty({
    description: 'The name of the status code',
    example: 'Conflict',
  })
  error: string;
}
