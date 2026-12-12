import {
  decimal,
  digest,
  emailHint,
  emailShape,
  equals,
  filled,
  localKey,
  phoneHint,
  phoneShape,
  sourceDate,
  sourceIdentifier,
  subtract,
  sum,
  type Decimal,
  type Issue,
  type Plan,
  type Row,
  type SourceFile,
  type SourceRecord,
  type Table,
} from "./core";

export type CatalogIdentity = {
  id: string;
  handle: string;
  title: { ar: string };
  variants: {
    id: string;
    sku: string;
    options: { name: string; value: string }[];
  }[];
};
type IndexedCustomer = { key: string; record: SourceRecord };
type OrderGroup = {
  identity: string;
  sourceId: string;
  records: SourceRecord[];
};
type StagedOrder = {
  key: string;
  sourceId: string;
  name: string;
  row: Row;
  records: SourceRecord[];
};

export function preparePlan(
  files: readonly SourceFile[],
  catalog: readonly CatalogIdentity[],
): Plan {
  if (files.length !== 4 || new Set(files.map((f) => f.kind)).size !== 4)
    throw new Error("INCOMPLETE_SOURCE_SET");
  files = [...files].sort((a, b) => a.kind.localeCompare(b.kind, "en"));
  const batchKey = localKey(
    "batch",
    files
      .map((f) => `${f.kind}:${f.hash}`)
      .sort()
      .join("|"),
  );
  const rows: Plan["rows"] = [],
    issues: Issue[] = [],
    summary: Record<string, number> = {};
  const count = (name: string, n = 1) => {
    summary[name] = (summary[name] || 0) + n;
  };
  const issue = (
    code: string,
    refs: SourceRecord[],
    severity: Issue["severity"] = "review",
  ) => {
    issues.push({ code, recordKeys: refs.map((r) => r.key), severity });
    count(`issue.${code}`);
  };
  const emit = (
    table: Table,
    identity: string,
    data: Record<string, unknown>,
  ) => {
    const key = localKey(table, `${batchKey}:${identity}`);
    // A missing optional COLUMN is unknown, distinct from an exported blank cell.
    const jsonData = JSON.parse(
      JSON.stringify(data, (_key, value) =>
        value === undefined ? null : value,
      ),
    ) as Record<string, unknown>;
    rows.push({ table, key, data: jsonData });
    return key;
  };
  const fileOf = (kind: SourceFile["kind"]) =>
    files.find((f) => f.kind === kind)!;
  const provenance = (record: SourceRecord) => ({ rawRecordKey: record.key });
  const validateMoney = (
    raw: string,
    refs: SourceRecord[],
    required = false,
  ) => {
    const value = decimal(raw);
    if ((filled(raw) || required) && !value)
      issue("INVALID_AMOUNT", refs, "block");
    if (value && value.units < 0n)
      issue("NEGATIVE_AMOUNT_REQUIRES_REVIEW", refs);
    return value;
  };
  const date = (raw: string, refs: SourceRecord[], required = false) => {
    const iso = filled(raw) ? sourceDate(raw) : null;
    if ((filled(raw) || required) && !iso)
      issue("INVALID_OR_UNZONED_DATE", refs, "block");
    return { raw, iso };
  };
  const enumCount = (prefix: string, value: string, allowed: string[]) =>
    count(`${prefix}.${allowed.includes(value) ? value : "unknown"}`);
  const currency = (raw: string, refs: SourceRecord[]) => {
    if (!/^[A-Z]{3}$/.test(raw)) issue("INVALID_CURRENCY", refs, "block");
    else count(`currency.${raw}`);
  };
  for (const file of files) {
    count(`source.${file.kind}.rows`, file.records.length);
    const fileKey = localKey("file", `${file.kind}:${file.hash}`);
    rows.push({
      table: "source_file",
      key: fileKey,
      data: {
        kind: file.kind,
        name: file.name,
        sha256: file.hash,
        bytes: file.bytes,
        headers: file.headers,
      },
    });
    for (const record of file.records)
      rows.push({
        table: "raw_record",
        key: record.key,
        data: { fileKey, recordNumber: record.number, values: record.row },
      });
  }

  const customerRows = fileOf("customers").records;
  const customers: IndexedCustomer[] = [];
  const exactEmail = new Map<string, Set<string>>(),
    foldedEmail = new Map<string, Set<string>>(),
    phone = new Map<string, Set<string>>();
  const add = (index: Map<string, Set<string>>, value: string, key: string) => {
    if (!filled(value)) return;
    const set = index.get(value) || new Set<string>();
    set.add(key);
    index.set(value, set);
  };
  const duplicateGroups = (key: string, entries: Map<string, Set<string>>) => {
    const duplicates = [...entries.values()].filter((v) => v.size > 1);
    count(`${key}.groups`, duplicates.length);
    count(
      `${key}.records`,
      duplicates.reduce((n, s) => n + s.size, 0),
    );
  };
  const customerIds = new Map<string, SourceRecord[]>();
  for (const record of customerRows) {
    const r = record.row,
      id = sourceIdentifier(r["Customer ID"]);
    if (id !== r["Customer ID"]) count("customerIdsWithSpreadsheetPrefix");
    if (!/^\d+$/.test(id))
      issue("CUSTOMER_ID_MISSING_OR_INVALID", [record], "block");
    else customerIds.set(id, [...(customerIds.get(id) || []), record]);
    const stableId = /^\d+$/.test(id)
      ? localKey("customer_identity", `shopify:${id}`)
      : null;
    const key = emit("customer", record.key, {
      ...provenance(record),
      stableIdentity: stableId,
      sourceCustomerId: id,
      sourceCustomerIdRaw: r["Customer ID"],
      firstName: r["First Name"],
      lastName: r["Last Name"],
      totalSpentRaw: r["Total Spent"],
      totalSpentCurrencyRaw: r.Currency ?? null,
      totalOrdersRaw: r["Total Orders"],
      noteRaw: r.Note,
      tagsRaw: r.Tags,
      taxExemptRaw: r["Tax Exempt"],
      accountState: "inactive_imported",
      emailVerified: false,
      authenticationImported: false,
    });
    customers.push({ key, record });
    count("customers");
    if (!filled(r["First Name"]) && !filled(r["Last Name"]))
      count("customerNameMissing");
    if (!filled(r.Currency)) count("customerSpentCurrencyUnspecified");
    validateMoney(r["Total Spent"], [record], true);
    if (!/^\d+$/.test(r["Total Orders"]))
      issue("INVALID_CUSTOMER_ORDER_COUNT", [record], "block");
    let contacts = 0,
      phones = 0;
    for (const [field, kind] of [
      ["Email", "email"],
      ["Phone", "phone"],
      ["Default Address Phone", "phone"],
    ] as const) {
      const raw = r[field];
      if (!filled(raw)) continue;
      if (kind === "phone" && /^'\+?\d+$/.test(raw))
        count("phoneFieldsWithSpreadsheetPrefix");
      contacts++;
      if (kind === "phone") phones++;
      const valid = kind === "email" ? emailShape(raw.trim()) : phoneShape(raw);
      emit("contact", `${record.key}:${field}`, {
        ...provenance(record),
        customerKey: key,
        field,
        kind,
        raw,
        lookupHint: kind === "email" ? emailHint(raw) : phoneHint(raw),
        syntaxValid: valid,
        verified: false,
      });
      if (!valid)
        issue(
          kind === "email" ? "INVALID_EMAIL_SHAPE" : "INVALID_PHONE_SHAPE",
          [record],
        );
      if (kind === "email") {
        count("customerEmailPresent");
        if (valid) {
          count("customerEmailValidShape");
          add(exactEmail, raw, key);
          add(foldedEmail, emailHint(raw), key);
        }
      } else {
        count(
          field === "Phone"
            ? "customerPrimaryPhonePresent"
            : "customerAddressPhonePresent",
        );
        if (valid) add(phone, phoneHint(raw), key);
      }
    }
    if (!filled(r.Email)) count("customerEmailMissing");
    if (!phones) count("customerPhoneMissing");
    if (!contacts) {
      count("customerNoContact");
      issue("CUSTOMER_WITHOUT_CONTACT", [record]);
    }
    const address: Row = Object.fromEntries(
      Object.entries(r).filter(([k]) => k.startsWith("Default Address ")),
    );
    if (Object.values(address).some(filled)) {
      emit("address", `customer:${record.key}`, {
        ...provenance(record),
        ownerKind: "customer_default",
        ownerKey: key,
        fields: address,
      });
      count("customerDefaultAddressSnapshots");
    }
    if (filled(r["Default Address Address1"])) count("customerStreetPresent");
    if (!filled(r["Default Address Country Code"]))
      count("customerAddressCountryMissing");
    if (
      filled(r["Default Address Address1"]) &&
      (!filled(r["Default Address City"]) ||
        !filled(r["Default Address Country Code"]))
    ) {
      count("customerIncompleteStreetAddress");
      issue("CUSTOMER_ADDRESS_INCOMPLETE", [record]);
    }
    for (const [channel, field] of [
      ["email", "Accepts Email Marketing"],
      ["sms", "Accepts SMS Marketing"],
      ["whatsapp", "Accepts WhatsApp Marketing"],
    ]) {
      const raw = r[field] || "",
        state =
          raw === "yes"
            ? "granted_in_source"
            : raw === "no"
              ? "denied_in_source"
              : "unknown";
      enumCount(`consent.${channel}`, raw, ["yes", "no"]);
      emit("consent", `${record.key}:${channel}`, {
        ...provenance(record),
        ownerKind: "customer",
        ownerKey: key,
        channel,
        raw,
        state,
        consentedAt: null,
        policyVersion: null,
        sendingAllowed: false,
      });
      if (state === "unknown") issue("UNKNOWN_CONSENT", [record]);
      if (
        raw === "yes" &&
        (channel === "email"
          ? !emailShape(r.Email?.trim() || "")
          : ![r.Phone, r["Default Address Phone"]]
              .filter(filled)
              .some(phoneShape))
      ) {
        count("grantedConsentWithoutUsableContact");
        issue("GRANTED_CONSENT_WITHOUT_CONTACT", [record]);
      }
    }
  }
  for (const records of customerIds.values())
    if (records.length > 1) issue("DUPLICATE_CUSTOMER_ID", records, "block");
  count("customerUniqueIds", customerIds.size);
  count(
    "customerDuplicateIdGroups",
    [...customerIds.values()].filter((rs) => rs.length > 1).length,
  );
  duplicateGroups("duplicateEmail", foldedEmail);
  duplicateGroups("duplicatePhone", phone);
  for (const group of [...foldedEmail.values(), ...phone.values()].filter(
    (s) => s.size > 1,
  ))
    issue(
      "SHARED_CUSTOMER_CONTACT",
      customers.filter((c) => group.has(c.key)).map((c) => c.record),
    );
  count(
    "activationEmailCandidates",
    customers.filter(
      (c) =>
        emailShape(c.record.row.Email?.trim() || "") &&
        foldedEmail.get(emailHint(c.record.row.Email))?.size === 1 &&
        customerIds.get(sourceIdentifier(c.record.row["Customer ID"]))
          ?.length === 1,
    ).length,
  );

  const orderRows = fileOf("orders").records;
  const nameIds = new Map<string, Set<string>>();
  for (const { row: r } of orderRows)
    if (filled(r.Name) && /^\d+$/.test(r.Id)) add(nameIds, r.Name, r.Id);
  const groups = new Map<string, OrderGroup>();
  for (const record of orderRows) {
    const r = record.row,
      ids = nameIds.get(r.Name);
    const id = /^\d+$/.test(r.Id)
      ? r.Id
      : !filled(r.Id) && ids?.size === 1
        ? [...ids][0]
        : "";
    if (!filled(r.Id) && id) count("orderContinuationRowsLinkedByUniqueName");
    if (!id) issue("ORDER_ID_UNRESOLVED", [record], "block");
    const identity = id ? `id:${id}` : `unresolved:${record.key}`;
    const group = groups.get(identity) || {
      identity,
      sourceId: id,
      records: [],
    };
    group.records.push(record);
    groups.set(identity, group);
  }
  for (const [name, ids] of nameIds)
    if (ids.size > 1)
      issue(
        "ORDER_NAME_MAPS_TO_MULTIPLE_IDS",
        orderRows.filter((r) => r.row.Name === name),
        "block",
      );

  const productNames = new Map<string, Set<string>>(),
    variantNames = new Map<string, Set<string>>(),
    skuCandidates = new Map<string, Set<string>>();
  const variantParents = new Map<string, string>();
  for (const p of catalog) {
    add(productNames, p.title.ar, p.id);
    for (const v of p.variants) {
      variantParents.set(v.id, p.id);
      const values = v.options.map((o) => o.value);
      const name =
        !values.length || (values.length === 1 && values[0] === "Default Title")
          ? p.title.ar
          : `${p.title.ar} - ${values.join(" / ")}`;
      add(variantNames, name, v.id);
      add(skuCandidates, v.sku, v.id);
    }
  }
  count("catalogProducts", catalog.length);
  count("catalogVariants", variantParents.size);
  const orders: StagedOrder[] = [],
    byId = new Map<string, StagedOrder>(),
    customerOrderCounts = new Map<string, number>();
  const orderFingerprints = new Map<string, SourceRecord[]>();
  for (const group of groups.values()) {
    const refs = group.records;
    // Only merge explicitly repeated order-level fields inside a proven order ID.
    // Conflicting nonempty values stay in raw rows and yield no selected value.
    const header: Row = {};
    for (const field of fileOf("orders").headers.filter(
      (k) =>
        !k.startsWith("Lineitem ") && !/^Tax \d /.test(k) && k !== "Vendor",
    )) {
      const values = [...new Set(refs.map((r) => r.row[field]).filter(filled))];
      header[field] = values.length === 1 ? values[0] : "";
      if (values.length > 1) issue("CONFLICTING_ORDER_HEADER", refs, "block");
    }
    const key = emit("order", group.identity, {
      rawRecordKeys: refs.map((r) => r.key),
      stableIdentity: group.sourceId
        ? localKey("order_identity", `shopify:${group.sourceId}`)
        : null,
      sourceOrderId: group.sourceId || null,
      nameRaw: header.Name,
      financialStatusRaw: header["Financial Status"],
      fulfillmentStatusRaw: header["Fulfillment Status"],
      currencyRaw: header.Currency,
      created: date(header["Created at"], refs, true),
      paid: date(header["Paid at"], refs),
      fulfilled: date(header["Fulfilled at"], refs),
      cancelled: date(header["Cancelled at"], refs),
      nextPaymentDue: date(header["Next Payment Due At"] || "", refs),
      customerKey: null,
      reconciliationState: "pending_review",
      historicalFields: header,
    });
    const order = {
      key,
      sourceId: group.sourceId,
      name: header.Name,
      row: header,
      records: refs,
    };
    orders.push(order);
    if (group.sourceId) byId.set(group.sourceId, order);
    count("orders");
    if (refs.length > 1) count("multiItemOrders");
    enumCount("financialStatus", header["Financial Status"], [
      "pending",
      "voided",
      "paid",
      "authorized",
      "partially_paid",
      "refunded",
      "partially_refunded",
    ]);
    enumCount("fulfillmentStatus", header["Fulfillment Status"], [
      "fulfilled",
      "unfulfilled",
      "partial",
      "restocked",
    ]);
    currency(header.Currency, refs);
    if (/^[A-Z]{3}$/.test(header.Currency))
      count(`orderCurrency.${header.Currency}`);
    if (filled(header["Cancelled at"])) count("cancelledOrders");
    if (filled(header["Cancelled at"]) && header["Financial Status"] === "paid")
      count("cancelledPaidOrders");
    if (filled(header["Paid at"])) count("ordersWithPaidAt");
    else if (header["Financial Status"] === "paid")
      count("paidOrdersWithoutPaidAt");
    if (filled(header["Fulfilled at"])) count("ordersWithFulfilledAt");
    const created = sourceDate(header["Created at"]);
    for (const field of ["Paid at", "Fulfilled at", "Cancelled at"]) {
      const iso = sourceDate(header[field]);
      if (created && iso && iso < created)
        issue("ORDER_EVENT_PRECEDES_CREATION", refs);
    }
    for (const field of [
      "Subtotal",
      "Shipping",
      "Taxes",
      "Total",
      "Discount Amount",
      "Refunded Amount",
      "Outstanding Balance",
      "Duties",
    ]) {
      const raw = header[field] || "",
        value = validateMoney(raw, refs, field === "Total");
      emit("order_amount", `${key}:${field}`, {
        orderKey: key,
        field,
        currencyRaw: header.Currency,
        raw,
        decimalText: value ? raw : null,
      });
      if (field === "Refunded Amount" && value && value.units !== 0n)
        count("ordersWithNonzeroRefund");
    }
    const subtotal = decimal(header.Subtotal),
      shipping = decimal(header.Shipping),
      taxes = decimal(header.Taxes),
      total = decimal(header.Total),
      discount = decimal(header["Discount Amount"]);
    if (subtotal && shipping && taxes && total) {
      const base = sum([subtotal, shipping, taxes]);
      if (equals(base, total)) count("orderTotalMatchesSubtotalShippingTax");
      else {
        count("orderTotalDiagnosticDifference");
        enumCount("orderTotalDifferenceStatus", header["Financial Status"], [
          "paid",
          "pending",
          "voided",
        ]);
        issue("ORDER_TOTAL_DIAGNOSTIC_DIFFERENCE", refs);
      }
      if (discount && equals(subtract(base, discount), total))
        count("orderTotalMatchesAdditionalDiscountFormula");
    } else count("orderTotalDiagnosticUnavailable");

    for (const type of ["Billing", "Shipping"]) {
      const fields = Object.fromEntries(
        Object.entries(header).filter(
          ([k]) => k.startsWith(type + " ") && k !== "Shipping Method",
        ),
      );
      if (Object.values(fields).some(filled)) {
        emit("address", `${key}:${type}`, {
          rawRecordKeys: refs.map((r) => r.key),
          ownerKind: `order_${type.toLowerCase()}`,
          ownerKey: key,
          fields,
        });
        count(`order${type}AddressSnapshots`);
      }
      if (!filled(header[`${type} Address1`]))
        count(`ordersMissing${type}Street`);
      if (
        filled(header[`${type} Address1`]) &&
        (!filled(header[`${type} City`]) || !filled(header[`${type} Country`]))
      )
        issue("ORDER_ADDRESS_INCOMPLETE", refs);
      if (
        filled(header[`${type} Phone`]) &&
        !phoneShape(header[`${type} Phone`])
      )
        issue("INVALID_ORDER_PHONE_SHAPE", refs);
    }
    emit("shipping", key, {
      orderKey: key,
      rawRecordKeys: refs.map((r) => r.key),
      methodRaw: header["Shipping Method"],
      fulfillmentStatusRaw: header["Fulfillment Status"],
      fulfilledAtRaw: header["Fulfilled at"],
      trackingNumber: null,
      shipmentId: null,
      carrierVerified: false,
    });
    if (!filled(header["Shipping Method"]))
      count("ordersMissingShippingMethod");
    emit("consent", `${key}:order`, {
      rawRecordKeys: refs.map((r) => r.key),
      ownerKind: "order",
      ownerKey: key,
      channel: "unspecified_marketing",
      raw: header["Accepts Marketing"],
      state: "historical_unverified",
      consentedAt: null,
      sendingAllowed: false,
    });
    enumCount("orderMarketing", header["Accepts Marketing"], ["yes", "no"]);

    const email = header.Email || "";
    if (!filled(email)) count("ordersMissingEmail");
    else if (!emailShape(email.trim()))
      issue("INVALID_ORDER_EMAIL_SHAPE", refs);
    const exact = exactEmail.get(email) || new Set<string>(),
      folded = foldedEmail.get(emailHint(email)) || new Set<string>();
    // Shipping/billing phone might belong to a recipient. It is evidence only.
    const phones = new Set(
      [header.Phone, header["Billing Phone"], header["Shipping Phone"]]
        .filter(filled)
        .flatMap((p) => [...(phone.get(phoneHint(p)) || [])]),
    );
    const emailSet = exact.size ? exact : folded;
    let relationship: string;
    if (emailSet.size > 1 || phones.size > 1) relationship = "ambiguous";
    else if (
      emailSet.size === 1 &&
      phones.size === 1 &&
      [...emailSet][0] !== [...phones][0]
    )
      relationship = "conflicting_contact";
    else if (exact.size === 1) relationship = "exact_email_candidate";
    else if (folded.size === 1) relationship = "folded_email_candidate";
    else if (phones.size === 1) relationship = "phone_candidate";
    else relationship = "unmatched";
    count(`customerOrderLink.${relationship}`);
    const candidates = new Set([...emailSet, ...phones]);
    for (const target of candidates)
      emit("candidate", `${key}:customer:${target}`, {
        subjectKind: "order_customer",
        subjectKey: key,
        targetKey: target,
        evidenceClass: relationship,
        approved: false,
      });
    if (relationship === "exact_email_candidate") {
      const customer = [...exact][0];
      customerOrderCounts.set(
        customer,
        (customerOrderCounts.get(customer) || 0) + 1,
      );
    } else issue(`CUSTOMER_LINK_${relationship.toUpperCase()}`, refs);
    if (relationship === "exact_email_candidate") {
      const customer = customers.find((c) => exact.has(c.key))!;
      if (
        customer.record.row["Accepts Email Marketing"] !==
        header["Accepts Marketing"]
      ) {
        count("marketingSnapshotDifferences");
        issue("MARKETING_SNAPSHOTS_DIFFER", refs);
      }
    }

    const lineFingerprints = new Map<string, SourceRecord[]>();
    const lineTotals: Decimal[] = [],
      lineDiscounts: Decimal[] = [];
    let validLineTotals = true;
    for (const [ordinal, record] of refs.entries()) {
      const r = record.row;
      if (
        ![r["Lineitem name"], r["Lineitem quantity"], r["Lineitem price"]].some(
          filled,
        )
      ) {
        count("orderRowsWithoutLineItem");
        issue("ORDER_ROW_WITHOUT_ITEM", [record]);
        continue;
      }
      count("orderItems");
      const lineFields = Object.fromEntries(
        Object.entries(r).filter(
          ([k]) =>
            k.startsWith("Lineitem ") || k === "Vendor" || /^Tax \d /.test(k),
        ),
      );
      const fingerprint = digest(JSON.stringify(lineFields));
      const repeats = lineFingerprints.get(fingerprint) || [];
      repeats.push(record);
      lineFingerprints.set(fingerprint, repeats);
      const quantity = r["Lineitem quantity"],
        price = validateMoney(r["Lineitem price"], [record], true);
      const lineDiscount = validateMoney(r["Lineitem discount"] || "", [
        record,
      ]);
      if (lineDiscount) lineDiscounts.push(lineDiscount);
      if (!/^[1-9]\d*$/.test(quantity)) {
        issue("INVALID_ITEM_QUANTITY", [record], "block");
        validLineTotals = false;
      } else {
        if (BigInt(quantity) <= BigInt(Number.MAX_SAFE_INTEGER))
          count("orderedUnits", Number(quantity));
        else issue("UNIT_COUNT_EXCEEDS_SUMMARY_PRECISION", [record], "block");
        if (price)
          lineTotals.push({ ...price, units: price.units * BigInt(quantity) });
      }
      if (!price) validLineTotals = false;
      if (filled(r["Lineitem compare at price"]))
        validateMoney(r["Lineitem compare at price"], [record]);
      for (let tax = 1; tax <= 5; tax++)
        if (filled(r[`Tax ${tax} Value`]))
          validateMoney(r[`Tax ${tax} Value`], [record]);
      const itemKey = emit("order_item", `${key}:${ordinal}`, {
        ...provenance(record),
        orderKey: key,
        ordinal,
        fingerprint,
        quantityRaw: quantity,
        unitPriceRaw: r["Lineitem price"],
        lineDiscountRaw: r["Lineitem discount"],
        compareAtRaw: r["Lineitem compare at price"],
        historicalNameRaw: r["Lineitem name"],
        historicalSkuRaw: r["Lineitem sku"],
        historicalVendorRaw: r.Vendor,
        lineFields,
        currencyRaw: header.Currency,
        productId: null,
        variantId: null,
        discountParsed: lineDiscount ? r["Lineitem discount"] : null,
      });
      const name = r["Lineitem name"] || "",
        sku = r["Lineitem sku"] || "";
      if (filled(sku)) count("itemsWithSku");
      else count("itemsWithoutSku");
      const variants = variantNames.get(name) || new Set<string>(),
        products = productNames.get(name) || new Set<string>(),
        skus = skuCandidates.get(sku) || new Set<string>();
      let evidence = "unmatched";
      if (variants.size === 1) evidence = "exact_title_option_candidate";
      else if (variants.size > 1 || products.size > 1)
        evidence = "ambiguous_title";
      else if (products.size === 1) evidence = "exact_product_title_only";
      else if (skus.size === 1) evidence = "sku_only_unverified";
      else if (skus.size > 1) evidence = "ambiguous_sku";
      if (
        variants.size === 1 &&
        filled(sku) &&
        (skus.size !== 1 || !skus.has([...variants][0]))
      )
        evidence = "title_sku_conflict";
      count(`itemLink.${evidence}`);
      for (const v of new Set([...variants, ...skus]))
        emit("candidate", `${itemKey}:variant:${v}`, {
          subjectKind: "item_variant",
          subjectKey: itemKey,
          targetKey: v,
          productId: variantParents.get(v),
          evidenceClass: evidence,
          approved: false,
        });
      for (const p of products)
        emit("candidate", `${itemKey}:product:${p}`, {
          subjectKind: "item_product",
          subjectKey: itemKey,
          targetKey: p,
          evidenceClass: evidence,
          approved: false,
        });
      if (evidence !== "exact_title_option_candidate")
        issue(`ITEM_LINK_${evidence.toUpperCase()}`, [record]);
    }
    for (const duplicates of lineFingerprints.values())
      if (duplicates.length > 1) {
        count("duplicateItemGroups");
        count("duplicateItemRows", duplicates.length);
        issue("DUPLICATE_LOOKING_ITEMS_PRESERVED", duplicates);
      }
    if (validLineTotals && subtotal) {
      if (discount && equals(subtract(sum(lineTotals), discount), subtotal))
        count("itemGrossLessOrderDiscountMatchesSubtotal");
      if (
        lineDiscounts.length === refs.length &&
        equals(subtract(sum(lineTotals), sum(lineDiscounts)), subtotal)
      )
        count("itemNetLineDiscountMatchesSubtotal");
      if (equals(sum(lineTotals), subtotal)) count("itemGrossMatchesSubtotal");
      else {
        count("itemGrossSubtotalDifference");
        if (discount && equals(subtract(sum(lineTotals), discount), subtotal))
          count("itemSubtotalExplainedByExportedDiscount");
        else {
          count("itemSubtotalUnexplainedDifference");
          issue("ITEM_SUBTOTAL_DIAGNOSTIC_DIFFERENCE", refs);
        }
      }
    }
  }
  for (const order of orders)
    if (filled(order.row.Email) || filled(order.row.Phone)) {
      const h = order.row;
      const fingerprint = digest(
        JSON.stringify([
          h.Email,
          h.Phone,
          h["Created at"],
          h.Total,
          h.Currency,
          order.records.map((r) =>
            Object.entries(r.row).filter(([k]) => k.startsWith("Lineitem ")),
          ),
        ]),
      );
      orderFingerprints.set(fingerprint, [
        ...(orderFingerprints.get(fingerprint) || []),
        order.records[0],
      ]);
    }
  for (const duplicates of orderFingerprints.values())
    if (duplicates.length > 1) {
      count("duplicateLookingOrderGroups");
      issue("DUPLICATE_LOOKING_ORDERS_PRESERVED", duplicates);
    }
  count("customersWithExactEmailOrderCandidates", customerOrderCounts.size);
  for (const c of customers) {
    const total = c.record.row["Total Orders"];
    if (
      /^\d+$/.test(total) &&
      BigInt(customerOrderCounts.get(c.key) || 0) > BigInt(total)
    ) {
      count("customerOrderCountLowerBoundConflicts");
      issue("CUSTOMER_LIFETIME_COUNT_BELOW_LINKED_SUBSET", [c.record]);
    }
  }

  const txRows = fileOf("transactions").records,
    txByOrder = new Map<string, SourceRecord[]>(),
    txFingerprints = new Map<string, SourceRecord[]>();
  for (const record of txRows) {
    const r = record.row,
      order = byId.get(r.Order);
    const fingerprint = digest(JSON.stringify(r)),
      duplicates = txFingerprints.get(fingerprint) || [];
    duplicates.push(record);
    txFingerprints.set(fingerprint, duplicates);
    emit("transaction", record.key, {
      ...provenance(record),
      orderKey: order?.key || null,
      sourceOrderId: r.Order,
      sourceName: r.Name,
      sourceTransactionId: null,
      fingerprint,
      kindRaw: r.Kind,
      statusRaw: r.Status,
      amountRaw: r.Amount,
      currencyRaw: r.Currency,
      created: date(r["Created At"], [record], true),
      gatewayRaw: r.Gateway,
      cardTypeRaw: r["Card Type"],
      paymentMethodRaw: r["Payment Method"],
      crossExportIdentity: "unavailable",
    });
    count("transactions");
    enumCount("transactionKind", r.Kind, [
      "sale",
      "capture",
      "refund",
      "void",
      "authorization",
    ]);
    enumCount("transactionStatus", r.Status, [
      "success",
      "pending",
      "failure",
      "error",
    ]);
    validateMoney(r.Amount, [record], true);
    currency(r.Currency, [record]);
    if (/^[A-Z]{3}$/.test(r.Currency))
      count(`transactionCurrency.${r.Currency}`);
    if (!order) {
      count("transactionsWithoutOrder");
      issue("TRANSACTION_ORDER_NOT_FOUND", [record], "block");
    } else {
      count("transactionsLinkedByOrderId");
      txByOrder.set(order.key, [...(txByOrder.get(order.key) || []), record]);
      if (order.name !== r.Name) {
        count("transactionOrderNameConflicts");
        issue("TRANSACTION_ORDER_NAME_CONFLICT", [record], "block");
      }
      if (order.row.Currency !== r.Currency) {
        count("transactionCurrencyConflicts");
        issue("TRANSACTION_ORDER_CURRENCY_CONFLICT", [record], "block");
      }
      const created = sourceDate(order.row["Created at"]),
        transactionDate = sourceDate(r["Created At"]);
      if (created && transactionDate && transactionDate < created) {
        count("transactionsBeforeOrderCreation");
        const gap = Date.parse(created) - Date.parse(transactionDate);
        if (gap <= 60_000) count("transactionsBeforeCreationWithinMinute");
        else if (gap > 3_600_000) count("transactionsBeforeCreationOverHour");
        issue(
          "TRANSACTION_PRECEDES_ORDER_CREATION",
          [record],
          gap <= 60_000 ? "info" : "review",
        );
      }
    }
  }
  for (const duplicates of txFingerprints.values())
    if (duplicates.length > 1) {
      count("duplicateTransactionGroups");
      count("duplicateTransactionRows", duplicates.length);
      issue("DUPLICATE_LOOKING_TRANSACTIONS_PRESERVED", duplicates);
    }
  for (const order of orders) {
    const tx = txByOrder.get(order.key) || [];
    if (!tx.length) {
      count("ordersWithoutTransactions");
      if (filled(order.row["Cancelled at"]))
        count("cancelledOrdersWithoutTransactions");
      enumCount(
        "missingTransactionFinancialStatus",
        order.row["Financial Status"],
        ["pending", "voided", "paid"],
      );
      issue("ORDER_WITHOUT_TRANSACTIONS", order.records);
      continue;
    }
    count("ordersWithTransactions");
    const successful = tx.filter((r) => r.row.Status === "success");
    const moneyRows = successful.filter((r) =>
      ["sale", "capture", "refund"].includes(r.row.Kind),
    );
    const captures = moneyRows.filter((r) => r.row.Kind !== "refund"),
      refunds = moneyRows.filter((r) => r.row.Kind === "refund");
    if (tx.every((r) => r.row.Status === "pending"))
      count("ordersWithPendingOnlyTransactions");
    if (!captures.length) {
      count("ordersWithoutSuccessfulCapture");
      if (order.row["Financial Status"] === "paid")
        issue("PAID_ORDER_WITHOUT_SUCCESSFUL_CAPTURE", order.records);
    }
    if (captures.length > 1) {
      count("ordersWithMultipleSuccessfulCaptures");
      issue("MULTIPLE_SUCCESSFUL_CAPTURE_OBSERVATIONS", order.records);
    }
    const comparable = moneyRows.every(
      (r) => r.row.Currency === order.row.Currency && decimal(r.row.Amount),
    );
    const total = decimal(order.row.Total),
      refunded = decimal(order.row["Refunded Amount"]);
    if (
      comparable &&
      refunded &&
      !equals(sum(refunds.map((r) => decimal(r.row.Amount)!)), refunded)
    ) {
      count("refundEvidenceDifferences");
      issue("REFUND_AMOUNT_WITHOUT_MATCHING_EVIDENCE", order.records);
    }
    if (captures.length && comparable && total && refunded) {
      const captured = sum(captures.map((r) => decimal(r.row.Amount)!)),
        returned = sum(refunds.map((r) => decimal(r.row.Amount)!));
      if (equals(subtract(captured, returned), subtract(total, refunded)))
        count("transactionNetMatchesOrderNet");
      else {
        count("transactionNetDifferences");
        issue("TRANSACTION_ORDER_NET_DIFFERENCE", order.records);
      }
    }
  }
  count("ordersMissingShipmentIdentifiers", orders.length);
  count("transactionRowsWithoutTransactionId", txRows.length);
  count("customersMissingConsentTimestampEvidence", customers.length);
  count("orderRowsWithoutCustomerId", orderRows.length);
  count("itemRowsWithoutProductVariantSourceIds", summary.orderItems || 0);
  count("reviewIssues", issues.filter((i) => i.severity === "review").length);
  count(
    "informationalObservations",
    issues.filter((i) => i.severity === "info").length,
  );
  count("blockingIssues", issues.filter((i) => i.severity === "block").length);
  for (const [i, value] of issues.entries())
    emit("issue", String(i), { ...value });
  return { schemaVersion: 1, batchKey, rows, issues, summary };
}
