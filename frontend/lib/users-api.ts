// Typed calls for /users (docs/api.md, Users). Admin only. Every request goes through api().
import { api, type Role, type User } from "@/lib/api";
import type { Paged } from "@/lib/invoice-api";

export type { Paged, Role, User };

/** Body of POST /users. */
export type UserInput = { name: string; email: string; password: string; role: Role };

/** Body of PATCH /users/:id. Send only the fields that changed. */
export type UserPatch = Partial<UserInput & { isActive: boolean }>;

export type UserListQuery = { page?: number; pageSize?: number; search?: string };

export function listUsers(query: UserListQuery, signal?: AbortSignal): Promise<Paged<User>> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));
  if (query.search) params.set("search", query.search);
  const qs = params.toString();
  return api<Paged<User>>(`/users${qs ? `?${qs}` : ""}`, { signal });
}

export function createUser(input: UserInput): Promise<User> {
  return api<User>("/users", { method: "POST", body: input });
}

export function updateUser(id: string, patch: UserPatch): Promise<User> {
  return api<User>(`/users/${id}`, { method: "PATCH", body: patch });
}
