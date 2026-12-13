import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { ErrorBanner, describeError } from "./error-banner";

const apiError = (status: number, message: string) => new ApiError(status, { statusCode: status, message });

// DESIGN.md, Words: say what happened, then what to do.
describe("describeError", () => {
  it("400 shows the server's message", () => {
    expect(describeError(apiError(400, "Reason is required"))).toMatchObject({
      title: "Check the form.",
      text: "Reason is required.",
      retry: null,
    });
  });
  it("403 says the person can't do this", () => {
    expect(describeError(apiError(403, "Not your document")).title).toBe("You can't do this.");
  });
  it("404 points back to the list", () => {
    expect(describeError(apiError(404, "Quotation not found")).text).toContain("Go back to the list");
  });
  it("any other 404 shows the server's message", () => {
    expect(describeError(apiError(404, "Nothing here"))).toMatchObject({ title: "That didn't work.", text: "Nothing here." });
  });
  it("409 asks for a reload", () => {
    const d = describeError(apiError(409, "Over the cap"));
    expect(d.retry).toBe("reload");
    expect(d.text).toContain("Over the cap");
  });
  it("5xx does not show server internals", () => {
    const d = describeError(apiError(500, "ECONNRESET at pg"));
    expect(d.title).toBe("Something went wrong on the server.");
    expect(d.text).not.toContain("ECONNRESET");
  });
  it("5xx and 429 offer Try again, other errors do not", () => {
    expect(describeError(apiError(500, "x")).retry).toBe("again");
    expect(describeError(apiError(429, "Slow down")).retry).toBe("again");
    expect(describeError(apiError(418, "Teapot")).retry).toBeNull();
  });
  it("a validation list becomes plain words", () => {
    const err = new ApiError(400, { statusCode: 400, message: ["items.0.unitPrice must not be less than 0"] });
    expect(describeError(err).text).toBe("Line 1 unit price must not be less than 0.");
  });
  it("a network failure says the server could not be reached", () => {
    expect(describeError(new TypeError("fetch failed")).title).toBe("Couldn't reach the server.");
  });
  it("status 0 (request never reached the server) is the same as a network failure", () => {
    expect(describeError(new ApiError(0, { statusCode: 0, message: "network" })).retry).toBe("again");
  });
});

describe("ErrorBanner", () => {
  it("shows nothing without an error", () => {
    const { container } = render(<ErrorBanner error={null} />);
    expect(container.textContent).toBe("");
  });
  it("shows an alert for an error", () => {
    render(<ErrorBanner error={apiError(403, "Not yours")} />);
    expect(screen.getByRole("alert").textContent).toContain("You can't do this.");
  });
  it("shows a Reload button for a 409 and Try again for a 5xx, only when a retry handler is given", async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ErrorBanner error={apiError(409, "Over the cap")} onRetry={onRetry} />);
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rerender(<ErrorBanner error={apiError(500, "x")} onRetry={onRetry} />);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    rerender(<ErrorBanner error={apiError(403, "No")} onRetry={onRetry} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
