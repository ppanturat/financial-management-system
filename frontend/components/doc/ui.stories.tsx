import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plus, Send } from "lucide-react";
import { Banner, Button, Card, Field, LinkButton, inputClass, type ButtonVariant } from "@/components/doc/ui";

const meta: Meta<typeof Button> = {
  title: "Shared/Button",
  component: Button,
  args: { children: "Save draft", variant: "primary" },
  argTypes: {
    variant: { control: "select", options: ["primary", "approve", "secondary", "reject", "delete", "accent"] },
  },
};
export default meta;

type Story = StoryObj<typeof Button>;

const variants: ButtonVariant[] = ["primary", "approve", "secondary", "reject", "delete", "accent"];

export const Default: Story = {};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      {variants.map((v) => (
        <Button key={v} variant={v}>
          {v[0].toUpperCase() + v.slice(1)}
        </Button>
      ))}
    </div>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Button variant="primary">
        <Plus size={18} aria-hidden />
        New quotation
      </Button>
      <Button variant="approve">
        <Send size={16} aria-hidden />
        Submit
      </Button>
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      {variants.map((v) => (
        <Button key={v} variant={v} disabled>
          {v[0].toUpperCase() + v.slice(1)}
        </Button>
      ))}
    </div>
  ),
};

/** The app shows loading as a disabled button with "...ing" text. */
export const Loading: Story = { args: { disabled: true, children: "Saving..." } };

export const Hover: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      {variants.map((v) => (
        <Button key={v} variant={v}>
          {v[0].toUpperCase() + v.slice(1)}
        </Button>
      ))}
    </div>
  ),
  parameters: { pseudo: { hover: true } },
};

export const KeyboardFocus: Story = {
  args: { children: "Focused" },
  parameters: { pseudo: { focusVisible: true } },
};

export const AsLink: StoryObj<typeof LinkButton> = {
  render: () => (
    <LinkButton href="/quotations/new" variant="primary">
      <Plus size={18} aria-hidden />
      New quotation
    </LinkButton>
  ),
};

// ---------- Banner ----------

export const Banners: Story = {
  name: "Banner / all tones",
  render: () => (
    <div className="flex max-w-2xl flex-col gap-3">
      <Banner tone="info">This draft belongs to Ben Sales. Only they can edit or submit it.</Banner>
      <Banner tone="warn">Waiting for an admin to decide. Editing is locked until they do.</Banner>
      <Banner tone="success">Approved by <b>Anna Admin</b> on 11/12/2026. It is locked.</Banner>
      <Banner tone="error">
        <b>Rejected.</b> Reason: Hosting price is out of date. Fix it and submit it again.
      </Banner>
      <Banner tone="error" action={<Button>Try again</Button>}>
        <b>Couldn&apos;t reach the server.</b> Check your connection and try again.
      </Banner>
    </div>
  ),
};

// ---------- Card ----------

export const Cards: Story = {
  name: "Card",
  render: () => (
    <div className="grid max-w-3xl gap-4 md:grid-cols-2">
      <Card title="Customer">
        <p className="text-sm">Green Leaf Co., Ltd.</p>
        <p className="text-sm text-muted">88 Sukhumvit Road, Bangkok 10110</p>
      </Card>
      <Card>
        <p className="text-sm">A card with no title.</p>
      </Card>
    </div>
  ),
};

// ---------- Field + input ----------

export const FormFields: Story = {
  name: "Field / states",
  render: () => (
    <div className="grid max-w-xl gap-4">
      <Field label="Customer name" htmlFor="f1" required>
        <input id="f1" className={`${inputClass()} h-11`} defaultValue="Green Leaf Co., Ltd." />
      </Field>
      <Field label="Tax ID" htmlFor="f2" hint="13 digits, optional.">
        <input id="f2" className={`${inputClass()} h-11`} placeholder="0105561234567" />
      </Field>
      <Field label="Valid until" htmlFor="f3" required error="Valid until must be on or after the issue date.">
        <input
          id="f3"
          type="date"
          className={`${inputClass(true)} h-11`}
          defaultValue="2026-12-01"
          aria-invalid
          aria-describedby="f3-error"
        />
      </Field>
      <Field label="Notes" htmlFor="f4">
        <textarea id="f4" className={`${inputClass()} min-h-24 py-2.5`} defaultValue="Locked while submitted." disabled />
      </Field>
    </div>
  ),
};
