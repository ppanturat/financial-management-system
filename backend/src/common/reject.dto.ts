import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

/** Body of PUT /<doc>/:id/reject. The reason is required, trimmed, and has no length cap. */
export class RejectDto {
  @ApiProperty({ example: 'Wrong unit price on line 2' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  reason: string;
}
