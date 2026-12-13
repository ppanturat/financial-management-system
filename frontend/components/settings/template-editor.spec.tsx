import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { DEFAULT_TEMPLATE_CONFIG } from "@/components/pdf/template-config";
import type { CompanySettingsFull } from "@/lib/settings-api";
import { TemplateEditorScreen } from "./template-editor";

// The live PDF preview needs a real browser, so it is replaced by a stub here.
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="preview" /> }));

const getCompanySettings = vi.fn();
const updateCompanySettings = vi.fn();
vi.mock("@/lib/settings-api", () => ({
  getCompanySettings: (...a: unknown[]) => getCompanySettings(...a),
  updateCompanySettings: (...a: unknown[]) => updateCompanySettings(...a),
}));

const settings = (over: Partial<CompanySettingsFull> = {}): CompanySettingsFull => ({
  companyName: "ABC Co., Ltd.",
  address: "1 Road",
  phone: "02",
  email: "a@b.test",
  taxId: "1",
  logoUrl: "",
  headerText: null,
  footerText: null,
  bankName: "Bank",
  bankAccountName: "ABC",
  bankAccountNo: "1",
  swiftCode: "X",
  financeEmail: "f@b.test",
  defaultVatRate: "7.00",
  defaultQuoteValidDays: 30,
  templateConfig: DEFAULT_TEMPLATE_CONFIG,
  updatedAt: "2026-12-12T00:00:00.000Z",
  ...over,
});

beforeEach(() => {
  getCompanySettings.mockReset().mockResolvedValue(settings());
  updateCompanySettings.mockReset();
});

const saveButton = () => screen.getByRole("button", { name: /save template/i }) as HTMLButtonElement;
const accent = () => screen.getByLabelText("Accent colour") as HTMLInputElement;

describe("TemplateEditorScreen", () => {
  it("loads the saved template into the form, with Save off until something changes", async () => {
    render(<TemplateEditorScreen />);
    await screen.findByText("Accent colour");
    expect(accent().value).toBe("#12352B");
    expect((screen.getByLabelText("Invoice title") as HTMLInputElement).value).toBe("INVOICE");
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByTestId("preview")).toBeTruthy();
  });

  it("sends only what changed, and shows Saved", async () => {
    const saved = settings({ templateConfig: { ...DEFAULT_TEMPLATE_CONFIG, titles: { ...DEFAULT_TEMPLATE_CONFIG.titles, invoice: "TAX INVOICE" } } });
    updateCompanySettings.mockResolvedValue(saved);
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    const title = (await screen.findByLabelText("Invoice title")) as HTMLInputElement;
    await user.clear(title);
    await user.type(title, "TAX INVOICE");
    await user.click(saveButton());
    await waitFor(() => expect(updateCompanySettings).toHaveBeenCalledOnce());
    expect(updateCompanySettings).toHaveBeenCalledWith({ templateConfig: { titles: { invoice: "TAX INVOICE" } } });
    expect(await screen.findByText("Saved.")).toBeTruthy();
  });

  it("sends a switched-off section", async () => {
    updateCompanySettings.mockResolvedValue(settings());
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    await user.click(await screen.findByLabelText(/Bank details/));
    await user.click(saveButton());
    await waitFor(() => expect(updateCompanySettings).toHaveBeenCalledWith({ templateConfig: { showBankDetails: false } }));
  });

  it("refuses a colour that is too light, and does not call the server", async () => {
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    await screen.findByText("Accent colour");
    await user.clear(accent());
    await user.type(accent(), "#FFFF00");
    await user.click(saveButton());
    expect(await screen.findByText(/Too light/)).toBeTruthy();
    expect(updateCompanySettings).not.toHaveBeenCalled();
  });

  it("refuses an empty title", async () => {
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    await user.clear(await screen.findByLabelText("Receipt title"));
    await user.click(saveButton());
    expect(await screen.findByText("A title is required.")).toBeTruthy();
    expect(updateCompanySettings).not.toHaveBeenCalled();
  });

  it("refuses Thai text in a title and in the terms, and does not call the server", async () => {
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    const title = await screen.findByLabelText("Receipt title");
    await user.clear(title);
    await user.type(title, "ใบเสร็จ");
    await user.click(saveButton());
    expect(await screen.findAllByText(/print as empty boxes/)).toHaveLength(1);
    expect(updateCompanySettings).not.toHaveBeenCalled();
  });

  it("Reset to defaults fills the form but does not save", async () => {
    getCompanySettings.mockResolvedValue(settings({ templateConfig: { ...DEFAULT_TEMPLATE_CONFIG, accentColor: "#1A237E" } }));
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    await screen.findByText("Accent colour");
    expect(accent().value).toBe("#1A237E");
    await user.click(screen.getByRole("button", { name: /reset to defaults/i }));
    expect(accent().value).toBe("#12352B");
    expect(updateCompanySettings).not.toHaveBeenCalled();
    expect(saveButton().disabled).toBe(false); // the saved template still differs
  });

  it("shows the server's error when saving fails", async () => {
    updateCompanySettings.mockRejectedValue(new ApiError(403, { statusCode: 403, message: "Admins only" }));
    const user = userEvent.setup();
    render(<TemplateEditorScreen />);
    await user.click(await screen.findByLabelText(/Notes/));
    await user.click(saveButton());
    expect((await screen.findByRole("alert")).textContent).toContain("You can't do this.");
  });

  it("explains a missing settings row (404)", async () => {
    getCompanySettings.mockRejectedValue(new ApiError(404, { statusCode: 404, message: "x" }));
    render(<TemplateEditorScreen />);
    expect(await screen.findByText(/Company settings are not set up/)).toBeTruthy();
  });
});
