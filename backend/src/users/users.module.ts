import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

// PrismaModule is global, so PrismaService needs no import here.
@Module({
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
