import { Module } from '@nestjs/common';
import { LogoStorage } from './logo-storage.js';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

// PrismaModule is global, so PrismaService needs no import here.
@Module({
  controllers: [SettingsController],
  providers: [SettingsService, LogoStorage],
})
export class SettingsModule {}
