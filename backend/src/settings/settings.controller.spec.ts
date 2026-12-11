import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { SettingsController } from './settings.controller.js';

// The 403 for a non-admin comes from the global RolesGuard, which reads this metadata.
describe('SettingsController roles', () => {
  const roles = (method: keyof SettingsController) =>
    new Reflector().get<string[] | undefined>(
      ROLES_KEY,
      SettingsController.prototype[method],
    );

  it('PATCH and the logo upload are admin only', () => {
    expect(roles('update')).toEqual(['ADMIN']);
    expect(roles('uploadLogo')).toEqual(['ADMIN']);
  });

  it('GET is open to any logged-in user (the PDFs need it)', () => {
    expect(roles('get')).toBeUndefined();
  });
});
