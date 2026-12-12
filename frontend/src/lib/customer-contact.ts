/** Match the Egyptian delivery mobile format enforced by Django. */
export function egyptianMobileIssue(value: string, required = false) {
  if (!value.trim()) return required ? "required" : "";
  const digits = value
    .replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.charCodeAt(0) % 16))
    .replace(/[\s().-]/gu, "")
    .replace(/^(?:\+20|0020)/u, "0");
  return /^01[0125][0-9]{8}$/u.test(digits) ? "" : "invalid";
}
