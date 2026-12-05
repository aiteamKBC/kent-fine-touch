import type { Locale } from "./model";
export function localizedInvalid(
  event: { target: EventTarget },
  locale: Locale,
) {
  const input = event.target;
  if (
    input instanceof HTMLInputElement ||
    input instanceof HTMLSelectElement ||
    input instanceof HTMLTextAreaElement
  ) {
    input.setCustomValidity(
      locale === "ar"
        ? "يرجى إدخال قيمة صحيحة في هذا الحقل."
        : "Please enter a valid value in this field.",
    );
  }
}
export function clearInvalid(event: { target: EventTarget }) {
  const input = event.target;
  if (
    input instanceof HTMLInputElement ||
    input instanceof HTMLSelectElement ||
    input instanceof HTMLTextAreaElement
  )
    input.setCustomValidity("");
}
