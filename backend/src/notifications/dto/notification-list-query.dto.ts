import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { DocListQueryDto } from '../../common/index.js';

/** `'true'` / `'false'` become booleans, empty means "not given"; anything else is a 400. */
const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

/** GET /notifications: `?page=1&pageSize=20&unread=true`. */
export class NotificationListQueryDto extends PickType(DocListQueryDto, [
  'page',
  'pageSize',
] as const) {
  @ApiPropertyOptional({ type: Boolean, description: 'true: unread only' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  unread?: boolean;
}
