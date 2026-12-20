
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
  // Lines already in the order: units bought, and the price of any added
  // unit (today's price; the server charges the same).
  bought?: number;
  addedUnit?: number;
};

function lineTotal(line: DraftBase) {
  const kept = Math.min(line.quantity, line.bought ?? line.quantity);
  return line.unit * kept + (line.addedUnit ?? line.unit) * (line.quantity - kept);
}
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
    bought: item.quantity,
    // Same rule as the server: only a changed product price makes added
    // units cost differently; otherwise they cost what the line does.
    addedUnit:
      item.currentPrice != null && item.currentPrice !== item.unitPrice
        ? item.currentPrice
        : item.unitPrice + item.customizationCharge,
  }));
}

const words = {
  ar: {
    quantity: "الكمية",
    remove: "إزالة",
    atLeastOne: "أبقِ منتجًا واحدًا على الأقل، أو استخدم «إلغاء الطلب».",
    preview: "الإجمالي المتوقع",
    addedPrice: "القطع الإضافية بالسعر الحالي:",
  },
  en: {
    quantity: "Quantity",
    remove: "Remove",
    atLeastOne: "Keep at least one product or use Cancel order.",
    preview: "Estimated total",
    addedPrice: "Extra units at today's price:",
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
              {line.addedUnit !== undefined && line.addedUnit !== line.unit && (
                <small>
                  {t.addedPrice} {money(line.addedUnit, locale)}
                </small>
              )}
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
                lines.reduce((sum, line) => sum + lineTotal(line), 0),
                locale,
              )}
            </strong>
          </p>
        )}
      </div>
    </div>
  );
}
