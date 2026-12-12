/**
 * After a failed check, scrolls to the first wrong field and puts the cursor in it,
 * so pressing Save or Submit never looks like it did nothing.
 * Waits one frame so React has marked the fields with aria-invalid.
 */
export function focusFirstError(root: HTMLElement | null): void {
  requestAnimationFrame(() => {
    const field = root?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!field) return;
    field.scrollIntoView({ block: "center" });
    field.focus({ preventScroll: true });
  });
}
