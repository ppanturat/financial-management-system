import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminOnly } from "./admin-only";

const useAuth = vi.fn();
vi.mock("@/components/auth-provider", () => ({ useAuth: () => useAuth() }));

beforeEach(() => useAuth.mockReset());

describe("AdminOnly", () => {
  it("shows the page to an admin", () => {
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });
    render(<AdminOnly>secret</AdminOnly>);
    expect(screen.getByText("secret")).toBeTruthy();
  });
  it("hides it from a user", () => {
    useAuth.mockReturnValue({ user: { role: "USER" } });
    render(<AdminOnly>secret</AdminOnly>);
    expect(screen.queryByText("secret")).toBeNull();
    expect(screen.getByText(/Only an admin can open this page/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the dashboard" }).getAttribute("href")).toBe("/dashboard");
  });
  it("hides it while nobody is loaded", () => {
    useAuth.mockReturnValue({ user: null });
    render(<AdminOnly>secret</AdminOnly>);
    expect(screen.queryByText("secret")).toBeNull();
  });
});
