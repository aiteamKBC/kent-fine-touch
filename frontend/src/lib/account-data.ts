import "server-only";
import { backend } from "./backend";
import { currentCustomer, currentCustomerId } from "./customer-session";
import type { Address, Order } from "@/components/store/account";

// Server loaders for the customer pages.
export async function accountData() {
  const customer = await currentCustomer();
  if (!customer) return null;
  const [addresses, orders] = await Promise.all([
    backend<{ addresses: Address[] }>("customers/me/addresses", {
      customer: customer.id,
    }),
    backend<{ orders: Order[] }>("customers/me/orders", {
      customer: customer.id,
    }),
  ]);
  return {
    customer,
    addresses: addresses.data!.addresses,
    orders: orders.data!.orders,
  };
}
export async function paymentMethods() {
  const { data } = await backend<{ paymentMethods: string[] }>(
    "checkout/options",
  );
  return data!.paymentMethods;
}
export async function customerOrder(number: string): Promise<Order | null> {
  const customer = await currentCustomerId();
  if (!customer || !/^\d{1,9}$/.test(number)) return null;
  try {
    const { data } = await backend<{ order: Order }>(
      `customers/me/orders/${number}`,
      { customer },
    );
    return data!.order;
  } catch {
    return null;
  }
}
// Only known on-site destinations are accepted after signing in.
export const safeNext = (value: unknown) =>
  value === "checkout" || value === "account" || value === "account/orders"
    ? value
    : "";
