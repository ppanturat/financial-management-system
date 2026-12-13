import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Check, Plus, Send, Trash2, X } from "lucide-react";
import { fn } from "storybook/test";
import { Button, LinkButton, type ButtonVariant } from "@/components/doc/ui";

const variants: ButtonVariant[] = ["primary", "approve", "secondary", "reject", "delete", "accent"];
const icons = { none: null, plus: Plus, send: Send, check: Check, x: X, trash: Trash2 };

type Args = {
  label: string;
  variant: ButtonVariant;
  icon: keyof typeof icons;
  disabled: boolean;
  /** The app shows loading as a disabled button with "...ing" text. */
  loading: boolean;
  loadingLabel: string;
  onClick: () => void;
};

function Demo({ label, variant, icon, disabled, loading, loadingLabel, onClick }: Args) {
  const Icon = icons[icon];
  return (
    <Button variant={variant} disabled={disabled || loading} onClick={onClick}>
      {Icon ? <Icon size={18} aria-hidden /> : null}
      {loading ? loadingLabel : label}
    </Button>
  );
}

const meta: Meta<Args> = {
  title: "Shared/Button",
  render: (args) => <Demo {...args} />,
  args: {
    label: "Save draft",
    variant: "primary",
    icon: "none",
    disabled: false,
    loading: false,
    loadingLabel: "Saving...",
    onClick: fn(),
  },
  argTypes: {
    variant: { control: "select", options: variants },
    icon: { control: "select", options: Object.keys(icons) },
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};
export const WithIcon: Story = { args: { label: "Submit", variant: "approve", icon: "send" } };
export const Disabled: Story = { args: { disabled: true } };
export const Loading: Story = { args: { loading: true } };

/** Every variant with the same label, icon and state. */
export const AllVariants: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-3">
      {variants.map((v) => (
        <Demo key={v} {...args} variant={v} label={`${args.label} (${v})`} />
      ))}
    </div>
  ),
};

export const Hover: Story = {
  render: AllVariants.render,
  parameters: { pseudo: { hover: true } },
};

export const KeyboardFocus: Story = { parameters: { pseudo: { focusVisible: true } } };

/** A link that looks like a button. Clicking logs "next/link::Link" with the URL. */
export const AsLink: StoryObj<Args & { href: string }> = {
  args: { href: "/quotations/new", label: "New quotation", icon: "plus" },
  render: ({ href, label, variant, icon }) => {
    const Icon = icons[icon];
    return (
      <LinkButton href={href} variant={variant}>
        {Icon ? <Icon size={18} aria-hidden /> : null}
        {label}
      </LinkButton>
    );
  },
};
