"use client";

import { localized, money, type Locale } from "@/lib/model";
import type { OrderItem } from "./account";
import {
  OrderProductPicker,
  type OrderDraftProduct,
} from "./order-product-picker";
import styles from "./account.module.css";

type DraftBase = {
  title: string;
  detail: string;
  unit: number;
  quantity: number;
};
export type OrderDraftLine = DraftBase &
  ({ id: number } | { variantId: string });

export function orderDraft(
  items: OrderItem[],
  locale: Locale,
): OrderDraftLine[] {
  return items.map((item) => ({
    id: item.id,
    title: localized(item.title, locale),
    detail: [
      ...item.options
        .filter((option) => option.value !== "Default Title")
        .map((option) => option.value),
      ...Object.entries(item.customization ?? {}).map(([key, value]) =>
        key === "logo"
          ? locale === "ar"
            ? "شعار مرفق"
            : "Logo attached"
          : value,
      ),
    ].join(" · "),
    unit: item.unitPrice + item.customizationCharge,
    quantity: item.quantity,
  }));
}

const words = {
  ar: {
    quantity: "الكمية",
    remove: "إزالة",
    atLeastOne: "أبقِ منتجًا واحدًا على الأقل، أو استخدم «إلغاء الطلب».",
    preview: "الإجمالي المتوقع",
  },
  en: {
    quantity: "Quantity",
    remove: "Remove",
    atLeastOne: "Keep at least one product or use Cancel order.",
    preview: "Estimated total",
  },
};

const maxLines = 50;
const maxQuantity = 99;

export function OrderItemsEditor({
  lines,
  locale,
  onChange,
}: {
  lines: OrderDraftLine[];
  locale: Locale;
  onChange: (lines: OrderDraftLine[]) => void;
}) {
  const t = words[locale];
  function addProduct(product: OrderDraftProduct) {
    const existing = lines.find(
      (line) => "variantId" in line && line.variantId === product.variantId,
    );
    if (existing ? existing.quantity >= maxQuantity : lines.length >= maxLines)
      return false;
    onChange(
      existing
        ? lines.map((line) =>
            line === existing ? { ...line, quantity: line.quantity + 1 } : line,
          )
        : [...lines, { ...product, quantity: 1 }],
    );
    return true;
  }

  return (
    <div className={styles.orderItemsEditor}>
      <ul className={styles.editableItems}>
        {lines.map((line, index) => (
          <li key={"id" in line ? `line-${line.id}` : `new-${line.variantId}`}>
            <div>
              <strong>{line.title}</strong>
              {line.detail && <small>{line.detail}</small>}
              <small>{money(line.unit, locale)}</small>
            </div>
            <label className={styles.orderItemQuantity}>
              {t.quantity}
              <input
                aria-label={`${t.quantity} ${line.title}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={maxQuantity}
                required
                value={line.quantity || ""}
                onChange={(event) => {
                  const quantity = Number(event.target.value);
                  onChange(
                    lines.map((item, position) =>
                      position === index ? { ...item, quantity } : item,
                    ),
                  );
                }}
              />
            </label>
            <button
              type="button"
              className={styles.orderItemRemove}
              aria-label={`${t.remove} ${line.title}`}
              onClick={() =>
                onChange(lines.filter((_, position) => position !== index))
              }
            >
              {t.remove}
            </button>
          </li>
        ))}
      </ul>
      {!lines.length && <p className="muted small">{t.atLeastOne}</p>}
      <div className={styles.orderEditorTools}>
        <OrderProductPicker locale={locale} onAdd={addProduct} />
        {lines.length > 0 && (
          <p className={styles.editTotal}>
            <span>{t.preview}</span>
            <strong>
              {money(
                lines.reduce((sum, line) => sum + line.unit * line.quantity, 0),
                locale,
              )}
            </strong>
          </p>
        )}
      </div>
    </div>
  );
}
