import type { Plan, SourceFile } from "./core";

export type Integrity = {
  files: number;
  ignored: number;
  tracked: number;
  history: number;
  unchanged: number;
  identityProductDifferences: number;
  identityVariantDifferences: number;
  identityBaselineAvailable: boolean;
};

/** Fixed labels + aggregate counts only. NEVER interpolate a source cell,
 * identifier, contact, address, note, payment reference, amount or date here.
 */
export function arabicReport(
  plan: Plan,
  files: readonly SourceFile[],
  integrity: Integrity,
): string {
  const n = (key: string) => plan.summary[key] || 0;
  const table = (entries: [string, number][]) =>
    "| البند | العدد |\n|---|---:|\n" +
    entries.map(([label, value]) => `| ${label} | ${value} |`).join("\n");
  return `# تدقيق ترحيل عملاء وطلبات Shopify — المرحلة الأولى

هذا التقرير يحتوي أعدادًا مجمّعة فقط؛ لا يتضمن هويات العملاء أو معلومات اتصالهم أو مبالغهم أو مراجع الدفع. لا تُعدّ المطابقة المقترحة إثباتًا لملكية حساب، ولا يُعدّ اختلاف حسابي إذنًا لتعديل المصدر.

## سلامة المصادر والخصوصية

${table([
  ["ملفات CSV المفحوصة بصيغة UTF-8 الصارمة وبنية حقول متسقة", files.length],
  ["الملفات المستبعدة من Git", integrity.ignored],
  ["الملفات المتتبعة حاليًا", integrity.tracked],
  ["الملفات ذات إدخالات في سجل Git المحلي المتاح", integrity.history],
  ["الملفات التي تطابقت بصماتها قبل التدقيق وبعده", integrity.unchanged],
  [
    "اختلافات هويات المنتجات مقارنة بالكتالوج المحلي للقراءة فقط",
    integrity.identityProductDifferences,
  ],
  [
    "اختلافات هويات المتغيرات مقارنة بالكتالوج المحلي للقراءة فقط",
    integrity.identityVariantDifferences,
  ],
  [
    "توفر كتالوج محلي للمقارنة فقط — 1 نعم / 0 لا",
    Number(integrity.identityBaselineAvailable),
  ],
])}

فحص التاريخ يخص سجل Git المحلي المتاح، ولا يثبت حالة نسخ احتياطية أو remotes لم تُفحص. حفظ مخرجات staging الحساسة على القرص اختياري ومشفّر فقط؛ وضع التشغيل المستخدم هنا تدقيق ومحاكاة في الذاكرة. لم تتغير المصادر أو بيانات التشغيل، ولم تُرسل رسائل ولم تُنشأ دفعات أو شحنات.

## العملاء والاتصال والعناوين والموافقات

${table([
  ["صفوف العملاء", n("customers")],
  ["عملاء دون اسم أول أو أخير", n("customerNameMissing")],
  [
    "سجلات Total Spent دون سياق عملة صريح",
    n("customerSpentCurrencyUnspecified"),
  ],
  ["معرفات العملاء المصدرية الفريدة", n("customerUniqueIds")],
  ["مجموعات معرفات العملاء المكررة", n("customerDuplicateIdGroups")],
  [
    "حقول معرف عميل ذات بادئة حماية Excel محفوظة في الأصل",
    n("customerIdsWithSpreadsheetPrefix"),
  ],
  [
    "حقول هاتف ذات بادئة حماية Excel محفوظة في الأصل",
    n("phoneFieldsWithSpreadsheetPrefix"),
  ],
  ["بريد إلكتروني موجود", n("customerEmailPresent")],
  ["بريد سليم شكليًا فقط", n("customerEmailValidShape")],
  ["عملاء دون بريد", n("customerEmailMissing")],
  ["هاتف العميل موجود", n("customerPrimaryPhonePresent")],
  ["هاتف العنوان موجود", n("customerAddressPhonePresent")],
  ["عملاء دون أي هاتف", n("customerPhoneMissing")],
  ["عملاء دون أي وسيلة اتصال", n("customerNoContact")],
  [
    "مجموعات البريد المشترك بعد مقارنة حذرة للحروف والمسافات",
    n("duplicateEmail.groups"),
  ],
  ["مجموعات الهاتف المشترك دون افتراض كود دولة", n("duplicatePhone.groups")],
  ["لقطات عنوان افتراضي بها حقول مصدرية", n("customerDefaultAddressSnapshots")],
  ["عنوان شارع موجود", n("customerStreetPresent")],
  ["عناوين شارع ناقصة المدينة أو الدولة", n("customerIncompleteStreetAddress")],
  [
    "عملاء دون كود دولة في العنوان الافتراضي",
    n("customerAddressCountryMissing"),
  ],
  ["موافقة نعم دون اتصال صالح للقناة", n("grantedConsentWithoutUsableContact")],
  ["موافقة بريد: نعم", n("consent.email.yes")],
  ["موافقة بريد: لا", n("consent.email.no")],
  ["موافقة SMS: نعم", n("consent.sms.yes")],
  ["موافقة SMS: لا", n("consent.sms.no")],
  ["موافقة WhatsApp: نعم", n("consent.whatsapp.yes")],
  ["موافقة WhatsApp: لا", n("consent.whatsapp.no")],
  [
    "عملاء دون دليل توقيت الموافقة أو نسخة السياسة",
    n("customersMissingConsentTimestampEvidence"),
  ],
  [
    "مرشحون لطلب تفعيل بالبريد بعد المراجعة والتحقق؛ غير مفعّلين",
    n("activationEmailCandidates"),
  ],
])}

تُفك فقط بادئة apostrophe المعروفة لحماية أرقام Excel عند تحليل معرف العميل أو مقارنة الهاتف، مع حفظ الحقل الأصلي وسبب التحليل. لا يُضاف كود دولة ولا تُصحح أرقام. تُحفظ الموافقات كدليل تاريخي منفصل لكل قناة؛ لا تتحول إلى إذن إرسال على النظام الجديد. البريد السليم شكليًا غير مُثبت الملكية. لا تُنشأ كلمات مرور أو حسابات دخول فعالة، ولا يستخدم الهاتف للدخول. لا تُدمج سجلات بسبب تشابه الأسماء أو العناوين.

## الطلبات وبنودها والشحن والإلغاء والاسترداد

${table([
  ["صفوف تصدير الطلبات", n("source.orders.rows")],
  ["طلبات تاريخية", n("orders")],
  ["طلبات متعددة البنود", n("multiItemOrders")],
  [
    "صفوف استمرار رُبطت باسم طلب ذي معرف مصدري وحيد",
    n("orderContinuationRowsLinkedByUniqueName"),
  ],
  ["بنود طلبات محفوظة", n("orderItems")],
  ["وحدات مطلوبة حسب المصدر", n("orderedUnits")],
  ["مجموعات بنود متشابهة محفوظة دون حذف", n("duplicateItemGroups")],
  ["مجموعات طلبات متشابهة محفوظة دون دمج", n("duplicateLookingOrderGroups")],
  ["طلبات بعملة EGP", n("orderCurrency.EGP")],
  ["مدفوعة حسب المصدر", n("financialStatus.paid")],
  ["معلّقة حسب المصدر", n("financialStatus.pending")],
  ["voided حسب المصدر", n("financialStatus.voided")],
  ["مكتملة التجهيز حسب المصدر", n("fulfillmentStatus.fulfilled")],
  ["جزئية التجهيز", n("fulfillmentStatus.partial")],
  ["غير مجهّزة", n("fulfillmentStatus.unfulfilled")],
  ["طلبات بتاريخ إلغاء", n("cancelledOrders")],
  ["طلبات ملغاة حالتها المالية مدفوعة في المصدر", n("cancelledPaidOrders")],
  ["طلبات بتاريخ دفع", n("ordersWithPaidAt")],
  ["طلبات بتاريخ اكتمال تجهيز", n("ordersWithFulfilledAt")],
  ["طلبات باسترداد غير صفري", n("ordersWithNonzeroRefund")],
  ["طلبات حالتها مدفوعة دون تاريخ دفع مصدري", n("paidOrdersWithoutPaidAt")],
  ["طلبات دون بريد", n("ordersMissingEmail")],
  ["طلبات دون شارع شحن", n("ordersMissingShippingStreet")],
  ["طلبات دون شارع فوترة", n("ordersMissingBillingStreet")],
  ["طلبات دون طريقة شحن", n("ordersMissingShippingMethod")],
  [
    "طلبات دون معرف شحنة أو رقم تتبع مصدري",
    n("ordersMissingShipmentIdentifiers"),
  ],
  ["طلبات بموافقة تسويق تاريخية نعم", n("orderMarketing.yes")],
  ["طلبات بموافقة تسويق تاريخية لا", n("orderMarketing.no")],
])}

تُحفظ الحالات المالية وحالات التجهيز التاريخية حرفيًا؛ لا تُحوّل إلى حالات ظهور المنتجات Active/Hidden. لا توفر هذه الملفات تفاصيل شحنات/شركات نقل/تتبع أو سجلات استرداد ببنودها. الصفر في عمود الاسترداد لا يثبت عدم وجود استردادات خارج نطاق هذا التصدير. لا تُنشأ استردادات أو شحنات تخمينية. أسماء المنتجات التاريخية وSKU والأسعار والخصومات والضرائب والكميات محفوظة كلقطة شراء، حتى إن اختلف الكتالوج الحالي.

## تسوية العملاء والطلبات

${table([
  [
    "مرشحات بريد مطابق حرفيًا بلا تعارض اتصال",
    n("customerOrderLink.exact_email_candidate"),
  ],
  [
    "مرشحات بريد بعد مقارنة الحروف والمسافات فقط",
    n("customerOrderLink.folded_email_candidate"),
  ],
  ["مرشحات هاتف فقط", n("customerOrderLink.phone_candidate")],
  ["مطابقات ملتبسة", n("customerOrderLink.ambiguous")],
  ["تعارض بين دليل البريد والهاتف", n("customerOrderLink.conflicting_contact")],
  ["طلبات بلا مرشح عميل", n("customerOrderLink.unmatched")],
  [
    "عملاء لهم مرشحات طلبات ببريد مطابق",
    n("customersWithExactEmailOrderCandidates"),
  ],
  [
    "اختلاف موافقة البريد بين لقطتي العميل والطلب",
    n("marketingSnapshotDifferences"),
  ],
  [
    "عدد طلبات العميل المصدري أقل من الجزء المرتبط المقترح",
    n("customerOrderCountLowerBoundConflicts"),
  ],
])}

ملف الطلبات لا يتضمن Customer ID. جميع الروابط أعلاه مقترحات غير معتمدة؛ لا يُكتب customerKey فعّال في الطلب ولا تُمنح صلاحية الاطلاع على الطلبات. هاتف الشحن قد يخص مستلمًا آخر، ولا يُستنتج كود دولة ولا تُربط الحسابات آليًا. اختلافات إجماليات العميل قد تعكس نطاقات/تواريخ تصدير مختلفة؛ Total Spent محفوظ دون إعادة احتساب أو استبدال.

تصدير العملاء لا يحدد عملة Total Spent ولا وقت توليد إحصاء العميل؛ تبقى العملة مجهولة ولا تُستنتج من عملة الطلبات. لا نقارن هذه القيمة كدفتر مالي كامل مع جزء الطلبات المرشحة.

## المعاملات والمقارنات المالية

${table([
  ["صفوف معاملات", n("transactions")],
  ["sale", n("transactionKind.sale")],
  ["void", n("transactionKind.void")],
  ["capture", n("transactionKind.capture")],
  ["refund", n("transactionKind.refund")],
  ["معاملات بعملة EGP", n("transactionCurrency.EGP")],
  ["ناجحة حسب المصدر", n("transactionStatus.success")],
  ["معلّقة حسب المصدر", n("transactionStatus.pending")],
  ["معاملات مرتبطة بمعرف طلب مصدري", n("transactionsLinkedByOrderId")],
  ["معاملات دون طلب", n("transactionsWithoutOrder")],
  ["تعارض اسم الطلب", n("transactionOrderNameConflicts")],
  ["تعارض العملات", n("transactionCurrencyConflicts")],
  ["طلبات لها معاملات", n("ordersWithTransactions")],
  ["طلبات دون معاملات", n("ordersWithoutTransactions")],
  ["طلبات ملغاة ضمن فاقد المعاملات", n("cancelledOrdersWithoutTransactions")],
  [
    "طلبات مفقودة المعاملات وحالتها مدفوعة",
    n("missingTransactionFinancialStatus.paid"),
  ],
  [
    "طلبات مفقودة المعاملات وحالتها معلّقة",
    n("missingTransactionFinancialStatus.pending"),
  ],
  [
    "طلبات مفقودة المعاملات وحالتها voided",
    n("missingTransactionFinancialStatus.voided"),
  ],
  ["طلبات لها معاملات معلّقة فقط", n("ordersWithPendingOnlyTransactions")],
  [
    "طلبات لها أكثر من سجل تحصيل ناجح",
    n("ordersWithMultipleSuccessfulCaptures"),
  ],
  ["مجموعات معاملات متطابقة محفوظة للمراجعة", n("duplicateTransactionGroups")],
  [
    "طلبات يطابق فيها صافي الحركات الناجحة صافي الطلب",
    n("transactionNetMatchesOrderNet"),
  ],
  ["طلبات بها اختلاف صافي معاملات/طلب", n("transactionNetDifferences")],
  ["اختلاف دليل الاسترداد", n("refundEvidenceDifferences")],
  [
    "Subtotal + Shipping + Taxes يطابق Total",
    n("orderTotalMatchesSubtotalShippingTax"),
  ],
  ["اختلاف في هذه المقارنة التشخيصية", n("orderTotalDiagnosticDifference")],
  [
    "مطابقة الصيغة بعد طرح Discount Amount إضافيًا — للمقارنة فقط",
    n("orderTotalMatchesAdditionalDiscountFormula"),
  ],
  ["فروق Total تخص طلبات مدفوعة", n("orderTotalDifferenceStatus.paid")],
  ["فروق Total تخص طلبات معلّقة", n("orderTotalDifferenceStatus.pending")],
  [
    "مجموع أسعار البنود × الكميات يطابق Subtotal",
    n("itemGrossMatchesSubtotal"),
  ],
  ["فروق إجمالي البنود/Subtotal الخام", n("itemGrossSubtotalDifference")],
  [
    "فروق مفسرة بالكامل بـ Discount Amount المصدري",
    n("itemSubtotalExplainedByExportedDiscount"),
  ],
  [
    "فروق بنود/Subtotal غير مفسرة بهذه الخصومات",
    n("itemSubtotalUnexplainedDifference"),
  ],
  [
    "معاملات تسبق إنشاء الطلب حسب التوقيت المصدري",
    n("transactionsBeforeOrderCreation"),
  ],
  [
    "إجمالي البنود ناقص Discount Amount يطابق Subtotal — تشخيص فقط",
    n("itemGrossLessOrderDiscountMatchesSubtotal"),
  ],
  [
    "إجمالي البنود ناقص خصومات البنود يطابق Subtotal",
    n("itemNetLineDiscountMatchesSubtotal"),
  ],
  [
    "معاملات تسبق إنشاء الطلب بدقيقة أو أقل",
    n("transactionsBeforeCreationWithinMinute"),
  ],
  [
    "معاملات تسبق إنشاء الطلب بأكثر من ساعة",
    n("transactionsBeforeCreationOverHour"),
  ],
])}

الحسابات باستخدام BigInt ومقياس عشري لكل قيمة، دون تقريب عائم أو تحويل عملات. لا تُطرح الخصومات مرتين ولا تُحتسب pending أو void كتحصيل. المقارنات تشخيصية لا تسويات محاسبية نهائية؛ الرسوم/تخصيص الخصومات غير المكتملة تظل بحاجة لأدلة. قد يبدأ الدفع قبل إنشاء سجل الطلب؛ الترتيب الزمني وحده ليس إثبات خطأ. لا تُعرض أي مبالغ في التقرير. جميع العملات والتواريخ ومناطقها الزمنية والقيم النصية الأصلية محفوظة في الخطة الخاصة.

ملف المعاملات لا يحتوي Transaction ID ولا Parent Transaction ID؛ لذلك يمكن ضمان إعادة تشغيل اللقطة نفسها دون تكرار، لكن لا يمكن اعتماد إزالة التكرار أو وصل pending إلى success عبر تصديرات مختلفة. كل صف محفوظ كملاحظة مصدرية مستقلة. لا تُجمع اللقطات المختلفة في دفتر مالي واحد ولا تُحذف صفوف متشابهة آليًا.

## تسوية بنود الطلبات والكتالوج

${table([
  ["منتجات مصدر الكتالوج", n("catalogProducts")],
  ["متغيرات مصدر الكتالوج", n("catalogVariants")],
  ["بنود تحتوي SKU", n("itemsWithSku")],
  ["بنود دون SKU", n("itemsWithoutSku")],
  [
    "مرشحات عنوان وخيارات مطابقة حرفيًا",
    n("itemLink.exact_title_option_candidate"),
  ],
  [
    "مرشحات عنوان منتج فقط دون تعيين متغير",
    n("itemLink.exact_product_title_only"),
  ],
  ["مرشحات SKU فقط غير معتمدة", n("itemLink.sku_only_unverified")],
  ["عنوان ملتبس", n("itemLink.ambiguous_title")],
  ["SKU ملتبس", n("itemLink.ambiguous_sku")],
  ["تعارض العنوان وSKU", n("itemLink.title_sku_conflict")],
  ["بنود بلا مطابقة", n("itemLink.unmatched")],
])}

لا توجد Product ID أو Variant ID أو Line Item ID مصدرية في ملف الطلبات. تُستخدم هويات handle/options الحالية نفسها التي ينتجها المستورد القائم، وتبقى النتائج مرشحات لا مفاتيح أجنبية معتمدة. SKU دليل بحث ثانوي فقط، وليس هوية. لا تُستبدل معلومات البيع التاريخية بمعلومات المنتج الحالية ولا تتحول المكونات إلى منتجات جديدة.

## القضايا غير المحسومة والجاهزية

${table([
  ["ملاحظات مانعة لصحة سجلات staging أو حقولها", n("blockingIssues")],
  ["ملاحظات مراجعة منفصلة، قد تخص السجل نفسه أكثر من مرة", n("reviewIssues")],
  [
    "ملاحظات معلوماتية لا تُعد أخطاء — التوقيت القصير قبل إنشاء الطلب",
    n("informationalObservations"),
  ],
])}

1. اعتماد روابط العملاء والطلبات بعد التحقق؛ لا تمنح مرشحات البريد أو الهاتف وحدها صلاحية الوصول للتاريخ.
2. توفير معرفات المنتجات والمتغيرات وبنود الطلبات لرفع ترشيحات الكتالوج إلى روابط موثوقة، وحسم غير المطابق والمتعارض دون تخمين.
3. استكمال الطلبات المفقودة المعاملات وتفسير فروق الصافي والخصومات وتعدد سجلات التحصيل؛ يلزم تصدير معرفات المعاملات والعلاقات الأم قبل دمج لقطات مالية مختلفة.
4. توفير تفاصيل الشحن والتتبع والاستردادات إن كانت مطلوبة؛ عدم وجودها في هذه الملفات ليس إذنًا لاختلاقها.
5. مراجعة جهات الاتصال الناقصة/المشتركة ودليل الموافقة التسويقية قبل أي تواصل؛ لا إرسال تلقائي.
6. اعتماد سياسة تفعيل الحسابات في ACCOUNT_ACTIVATION.ar.md وتجهيز PostgreSQL خاص وصلاحياته والنسخ المشفرة وخطة القبول قبل أي ترحيل تشغيلي.

الجاهزية: **جاهزة لتدقيق وإعادة تشغيل staging المعزول، وغير معتمدة للاستيراد التشغيلي أو تفعيل الحسابات أو التحصيل/الشحن**. عدم وجود أخطاء بنيوية مانعة لا يعني حل القضايا المرجعية أو اعتماد التشغيل. ملفات الواجهة وتحسينات P0/P1 وSEO والتعريب خارج نطاق هذه المرحلة.

المراجع: [بنية تصدير الطلبات والمعاملات من Shopify](https://help.shopify.com/en/manual/fulfillment/managing-orders/exporting-orders)، [إرشادات OWASP للاسترجاع والتحقق بالرموز](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
`;
}
