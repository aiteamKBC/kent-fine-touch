import type { Role } from "./model";
export const permissions = {
  SUPER_ADMIN: [
    "products:read",
    "products:write",
    "content:write",
    "design:write",
    "orders:read",
    "orders:write",
    // Deleting an order (cancels it before shipping): Super Admin only.
    "orders:delete",
    "customers:read",
    // Setting a new password for a customer who forgot theirs.
    "customers:password",
    // Deleting a customer account: Super Admin only.
    "customers:delete",
    "payments:write",
    "reports:read",
    "staff:write",
    "technical:write",
  ],
  ADMIN: [
    "products:read",
    "products:write",
    "content:write",
    "design:write",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:password",
    "payments:write",
    "reports:read",
  ],
} as const satisfies Record<Role, readonly string[]>;
// Sections a Super Admin grants to each Admin (Admin › Staff or Django
// Administration); ticking every section gives exactly the Admin list above.
// Super Admins always have everything. Mirrors backend/kent/permissions.py.
export const sections = {
  orders: ["orders:read"],
  orders_status: ["orders:write"],
  orders_payment: ["payments:write"],
  customers: ["customers:read", "customers:password"],
  products: ["products:read", "products:write"],
  design: ["design:write", "content:write"],
  reports: ["reports:read"],
} as const satisfies Record<string, readonly string[]>;
export type Section = keyof typeof sections;
export const sectionKeys = Object.keys(sections) as Section[];
// Changing an order's status or recording a payment needs the Orders section.
export const sectionsNeedingOrders: readonly Section[] = [
  "orders_status",
  "orders_payment",
];
export const sectionLabels: Record<Section, string> = {
  orders: "الطلبات",
  orders_status: "تغيير حالة الطلب",
  orders_payment: "تسجيل استلام المبلغ",
  customers: "العملاء",
  products: "المنتجات والمجموعات",
  design: "التصميم والمحتوى",
  reports: "التقارير وسجل المبيعات",
};

// What one staff member may do: their role, and for a signed-in account the
// exact permissions the backend computed (role plus granted sections).
export type Access = { role: Role; permissions: readonly string[] };
export function can(who: Access | Role | null, permission: string) {
  if (!who) return false;
  if (typeof who === "object") return who.permissions.includes(permission);
  // Unknown or removed roles (including a historical "EDITOR") have no access.
  if (!Object.hasOwn(permissions, who)) return false;
  return (permissions[who] as readonly string[]).includes(permission);
}

// Administration sections and the permission each needs. A section may also
// be opened with a narrower "limited" permission (none does today: staff
// management is Super Admin only and Admins do not see it at all). The UI and
// the API both use this single rule, so they cannot disagree.
export const operations = {
  orders: { full: "orders:read" },
  payments: { full: "payments:write" },
  customers: { full: "customers:read" },
  // Contact us messages: whoever can see customers reads them.
  messages: { full: "customers:read" },
  // Sales history: transactions, customers and products sold.
  history: { full: "reports:read" },
  design: { full: "design:write" },
  // Super Admin only; hidden from Admin (owner decision).
  staff: { full: "staff:write" },
} as const satisfies Record<string, { full: string; limited?: string }>;
export type Operation = keyof typeof operations;
export type OperationScope = "full" | "limited";
export function isOperation(value: string): value is Operation {
  return Object.hasOwn(operations, value);
}
export function operationScope(
  role: Access | Role | null,
  operation: Operation,
): OperationScope | null {
  const rule: { full: string; limited?: string } = operations[operation];
  if (can(role, rule.full)) return "full";
  if (rule.limited && can(role, rule.limited)) return "limited";
  return null;
}
