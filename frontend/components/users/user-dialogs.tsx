"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { Dialog } from "@/components/doc/dialog";
import { Banner, Button, Field, inputClass } from "@/components/doc/ui";
import { ApiError } from "@/lib/api";
import { createUser, updateUser, type Role, type User, type UserPatch } from "@/lib/users-api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Couldn't reach the server. Check your connection and try again.";
}

type Errors = Partial<Record<"name" | "email" | "password", string>>;

function validate(name: string, email: string, password: string, passwordRequired: boolean): Errors {
  const e: Errors = {};
  if (!name.trim()) e.name = "Enter a name.";
  if (!email.trim()) e.email = "Enter an email.";
  else if (!EMAIL_RE.test(email.trim())) e.email = "Enter a valid email, like name@company.com.";
  if (passwordRequired || password) {
    if (password.length < 8 || password.length > 72) e.password = "Use 8 to 72 characters.";
  }
  return e;
}

function RoleSelect({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
  return (
    <Field label="Role" htmlFor="user-role" required>
      <select
        id="user-role"
        value={value}
        onChange={(e) => onChange(e.target.value as Role)}
        className={`${inputClass()} h-11`}
      >
        <option value="USER">User</option>
        <option value="ADMIN">Admin</option>
      </select>
    </Field>
  );
}

function TextField({
  id,
  label,
  type = "text",
  value,
  onChange,
  error,
  hint,
  required,
  autoComplete,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <Field label={label} htmlFor={id} required={required} error={error} hint={hint}>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${inputClass(Boolean(error))} h-11`}
      />
    </Field>
  );
}

export function NewUserDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("USER");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validate(name, email, password, true);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setFailure(null);
    try {
      await createUser({ name: name.trim(), email: email.trim(), password, role });
      onSaved();
    } catch (err) {
      setFailure(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title="New user" onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField id="user-name" label="Name" value={name} onChange={setName} error={errors.name} required />
        <TextField
          id="user-email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          error={errors.email}
          autoComplete="off"
          required
        />
        <TextField
          id="user-password"
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint="8 to 72 characters."
          autoComplete="new-password"
          required
        />
        <RoleSelect value={role} onChange={setRole} />
        {failure ? <Banner tone="error">{failure}</Banner> : null}
        <div className="flex justify-end gap-2.5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Creating..." : "Create user"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function EditUserDialog({
  user,
  onClose,
  onSaved,
}: {
  user: User;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user: me, updateUser: setMe } = useAuth();
  const isSelf = me?.id === user.id;
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState<Role>(user.role);
  const [isActive, setIsActive] = useState(user.isActive);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validate(name, email, password, false);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const patch: UserPatch = {};
    if (name.trim() !== user.name) patch.name = name.trim();
    if (email.trim().toLowerCase() !== user.email) patch.email = email.trim();
    if (!isSelf && role !== user.role) patch.role = role;
    if (!isSelf && isActive !== user.isActive) patch.isActive = isActive;
    if (password) patch.password = password;
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setFailure(null);
    try {
      const saved = await updateUser(user.id, patch);
      if (isSelf) setMe(saved);
      onSaved();
    } catch (err) {
      setFailure(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title="Edit user" onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <TextField id="user-name" label="Name" value={name} onChange={setName} error={errors.name} required />
        <TextField
          id="user-email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          error={errors.email}
          autoComplete="off"
          required
        />
        {isSelf ? (
          <p className="text-xs text-muted">
            You can&apos;t change your own role or deactivate yourself. Ask another admin.
          </p>
        ) : (
          <>
            <RoleSelect value={role} onChange={setRole} />
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
              <span>
                <span className="block text-[13px] font-medium text-[#3C4843]">Active</span>
                <span className="block text-xs text-muted">Inactive users can&apos;t log in.</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className="relative h-6 w-11 shrink-0 rounded-full bg-[#C9CFCB] transition-colors peer-checked:bg-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-lavender-500 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
              />
            </label>
          </>
        )}
        <TextField
          id="user-password"
          label="New password (optional)"
          type="password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint="Leave blank to keep the current password. 8 to 72 characters."
          autoComplete="new-password"
        />
        {isSelf ? null : (
          <p className="text-xs text-muted">
            Deactivating the user or changing their password signs them out within 15 minutes.
          </p>
        )}
        {failure ? <Banner tone="error">{failure}</Banner> : null}
        <div className="flex justify-end gap-2.5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
