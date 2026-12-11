import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { QuotationController } from './quotation.controller.js';

// The 403 for a non-admin on approve and reject comes from the global RolesGuard,
// which reads this metadata (see auth/guards/guards.spec.ts).
describe('QuotationController roles', () => {
  const roles = (method: keyof QuotationController) =>
    new Reflector().get<string[] | undefined>(
      ROLES_KEY,
      QuotationController.prototype[method],
    );

  it('approve and reject are admin only', () => {
    expect(roles('approve')).toEqual(['ADMIN']);
    expect(roles('reject')).toEqual(['ADMIN']);
  });

  it('submit is open to any logged-in user (ownership is checked in the service)', () => {
    expect(roles('submit')).toBeUndefined();
  });
});
