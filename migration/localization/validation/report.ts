import type { auditAndRevise } from "./audit";
type RecordWithRef = ReturnType<typeof auditAndRevise>["ledger"][number] & {
  reviewRef: string;
};

export function missingSpecificationsReport(
  records: readonly RecordWithRef[],
): string {
  const affected = records.filter(
    (record) =>
      !record.dimensions.established ||
      record.variants.every((variant) => variant.weight.grams === null),
  );
  const escapeCell = (text: string) =>
    text.replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
  return [
    "# بيانات تحتاج قياسًا أو تأكيدًا من المالك",
    "",
    "توفير القيم التالية، أو اعتماد عدم عرض المعلومة غير المثبتة مؤقتًا. صفر وزن Shopify لا يعني أن المنتج بلا وزن.",
    "",
    "| المرجع | المنتج | أبعاد غير مثبتة | وزن غير مثبت في Shopify |",
    "| --- | --- | --- | --- |",
    ...affected.map(
      (record) =>
        `| ${record.reviewRef} | ${escapeCell(record.title)} | ${!record.dimensions.established ? "نعم" : "—"} | ${record.variants.every((variant) => variant.weight.grams === null) ? "نعم" : "—"} |`,
    ),
    "",
    "أبعاد الأطقم العامة 60×45×15 أو 60×45×30 سم: هل تخص الطقم أم التغليف؟ حقول أبعاد التغليف في CSV فارغة، فلا توجد مطابقة تحسم معناها.",
    "",
  ].join("\n");
}
