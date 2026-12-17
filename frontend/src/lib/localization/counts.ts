/** Counted nouns in Arabic, which change form with the number:
 * طلب واحد، طلبان، 3 طلبات، 11 طلبًا، 100 طلب، 103 طلبات. */
const nouns = {
  order: ["طلب واحد", "طلبان", "طلبات", "طلبًا", "طلب"],
  piece: ["قطعة واحدة", "قطعتان", "قطع", "قطعة", "قطعة"],
  customer: ["عميل واحد", "عميلان", "عملاء", "عميلًا", "عميل"],
  product: ["منتج واحد", "منتجان", "منتجات", "منتجًا", "منتج"],
} as const;

export function arabicCount(n: number, noun: keyof typeof nouns): string {
  const [one, two, few, many, plain] = nouns[noun];
  if (n === 1) return one;
  if (n === 2) return two;
  const rest = n % 100;
  if (rest >= 3 && rest <= 10) return `${n} ${few}`;
  if (rest >= 11) return `${n} ${many}`;
  return `${n} ${plain}`;
}
