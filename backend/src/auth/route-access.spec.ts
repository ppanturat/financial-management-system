import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import { ActivityLogsController } from '../activity-logs/activity-logs.controller.js';
import { DashboardController } from '../dashboard/dashboard.controller.js';
import { HealthController } from '../health/health.controller.js';
import { InvoiceController } from '../invoice/invoice.controller.js';
import { LineController } from '../line/line.controller.js';
import { NotificationsController } from '../notifications/notifications.controller.js';
import { QuotationController } from '../quotation/quotation.controller.js';
import { RealtimeController } from '../realtime/realtime.controller.js';
import { ReceiptController } from '../receipt/receipt.controller.js';
import { SettingsController } from '../settings/settings.controller.js';
import { UsersController } from '../users/users.controller.js';
import { AuthController } from './auth.controller.js';
import { IS_PUBLIC_KEY } from './decorators/public.decorator.js';
import { ROLES_KEY } from './decorators/roles.decorator.js';

/**
 * Who may call each route, from docs/api.md (spec section 8):
 * - public: no login (@Public). Only login, refresh, health and the LINE webhook.
 * - admin: @Roles('ADMIN').
 * - user: any logged-in user (ownership is checked in the service).
 * A new route fails this test until it is added here, so a missing guard is caught in CI.
 */
const EXPECTED: Record<string, 'public' | 'admin' | 'user'> = {
  'POST /auth/login': 'public',
  'POST /auth/refresh': 'public',
  'POST /auth/logout': 'user',
  'GET /auth/me': 'user',
  'GET /health': 'public',

  'GET /users': 'admin',
  'POST /users': 'admin',
  'PATCH /users/:id': 'admin',
  'GET /activity-logs': 'admin',

  ...docRoutes('quotation'),
  ...docRoutes('invoice'),
  'POST /invoice/from-quotation/:quotationId': 'user',
  ...docRoutes('receipt'),

  'GET /notifications': 'user',
  'PUT /notifications/read-all': 'user',
  'PUT /notifications/:id/read': 'user',

  'GET /settings/company': 'user',
  'PATCH /settings/company': 'admin',
  'POST /settings/company/logo': 'admin',

  'POST /line/link-code': 'user',
  'DELETE /line/link': 'user',
  'POST /line/webhook': 'public',

  'GET /realtime/token': 'user',

  'GET /dashboard': 'user',
};

function docRoutes(doc: string): Record<string, 'admin' | 'user'> {
  return {
    [`GET /${doc}`]: 'user',
    [`POST /${doc}`]: 'user',
    [`GET /${doc}/:id`]: 'user',
    [`PUT /${doc}/:id`]: 'user',
    [`DELETE /${doc}/:id`]: 'user',
    [`PUT /${doc}/:id/submit`]: 'user',
    [`PUT /${doc}/:id/approve`]: 'admin',
    [`PUT /${doc}/:id/reject`]: 'admin',
  };
}

const CONTROLLERS = [
  ActivityLogsController,
  AuthController,
  DashboardController,
  HealthController,
  InvoiceController,
  LineController,
  NotificationsController,
  QuotationController,
  RealtimeController,
  ReceiptController,
  SettingsController,
  UsersController,
];

const joinPath = (...parts: unknown[]): string =>
  '/' +
  parts
    .map((p) => (typeof p === 'string' ? p : '').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');

/** Reads the routes and their guards the same way the global guards do. */
function actualRoutes(): Record<string, string> {
  const reflector = new Reflector();
  const routes: Record<string, string> = {};
  for (const controller of CONTROLLERS) {
    const base: unknown = Reflect.getMetadata(PATH_METADATA, controller);
    const proto = controller.prototype as unknown as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(proto)) {
      const handler = proto[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const path: unknown = Reflect.getMetadata(PATH_METADATA, handler);
      if (path === undefined) continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as number;
      const targets = [handler, controller];
      const isPublic = reflector.getAllAndOverride<boolean>(
        IS_PUBLIC_KEY,
        targets,
      );
      const roles = reflector.getAllAndOverride<string[] | undefined>(
        ROLES_KEY,
        targets,
      );
      const key = `${RequestMethod[method]} ${joinPath(base, path)}`;
      routes[key] = isPublic
        ? 'public'
        : roles?.includes('ADMIN') && !roles.includes('USER')
          ? 'admin'
          : 'user';
    }
  }
  return routes;
}

describe('route access (spec section 8)', () => {
  it('every route has the guard docs/api.md says', () => {
    expect(actualRoutes()).toEqual(EXPECTED);
  });

  it('only login, refresh, health and the LINE webhook are public', () => {
    const open = Object.entries(actualRoutes())
      .filter(([, access]) => access === 'public')
      .map(([route]) => route)
      .sort();
    expect(open).toEqual([
      'GET /health',
      'POST /auth/login',
      'POST /auth/refresh',
      'POST /line/webhook',
    ]);
  });
});
