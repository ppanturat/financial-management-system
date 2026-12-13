import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { Field, inputClass } from "@/components/doc/ui";

type Args = {
  label: string;
  kind: "text" | "date" | "number" | "textarea";
  value: string;
  placeholder: string;
  required: boolean;
  hint: string;
  error: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

const meta: Meta<Args> = {
  title: "Shared/Field",
  render: ({ label, kind, value, placeholder, required, hint, error, disabled, onChange }) => {
    const props = {
      id: "story-field",
      defaultValue: value,
      placeholder,
      disabled,
      "aria-invalid": !!error,
      "aria-describedby": error ? "story-field-error" : undefined,
      onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    };
    return (
      <div className="max-w-md">
        <Field label={label} htmlFor="story-field" required={required} hint={hint || undefined} error={error || null}>
          {kind === "textarea" ? (
            <textarea {...props} className={`${inputClass(!!error)} min-h-24 py-2.5`} />
          ) : (
            <input {...props} type={kind} className={`${inputClass(!!error)} h-11`} />
          )}
        </Field>
      </div>
    );
  },
  args: {
    label: "Customer name",
    kind: "text",
    value: "Green Leaf Co., Ltd.",
    placeholder: "",
    required: true,
    hint: "",
    error: "",
    disabled: false,
    onChange: fn(),
  },
  argTypes: { kind: { control: "inline-radio", options: ["text", "date", "number", "textarea"] } },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};
export const WithHint: Story = { args: { label: "Tax ID", value: "", placeholder: "0105561234567", required: false, hint: "13 digits, optional." } };
export const WithError: Story = {
  args: { label: "Valid until", kind: "date", value: "2026-12-01", error: "Valid until must be on or after the issue date." },
};
export const Disabled: Story = { args: { label: "Notes", kind: "textarea", value: "Locked while submitted.", required: false, disabled: true } };
