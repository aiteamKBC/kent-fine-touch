/** Public projection only: keep stored Arabic/English and review state intact.
 * Generated or editor-saved English is not published until marked complete.
 */
export function reviewedPublicCopy(
  value: Readonly<{ ar: string; en: string }>,
  status: "missing" | "review" | "complete",
): { ar: string; en: string } {
  return { ar: value.ar, en: status === "complete" ? value.en : "" };
}
