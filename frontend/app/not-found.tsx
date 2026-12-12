import { LinkButton } from "@/components/doc/ui";

/** Shown for an address that matches no page. */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-[30px] font-semibold text-forest-900">Page not found</h1>
      <p className="max-w-sm text-sm text-muted">The address may be wrong, or the page has moved.</p>
      <LinkButton href="/" variant="primary">
        Go to the start page
      </LinkButton>
    </main>
  );
}
