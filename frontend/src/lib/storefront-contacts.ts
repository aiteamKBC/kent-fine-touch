import "server-only";
import { cache } from "react";
import { backend } from "./backend";
import type { CustomerServiceContact } from "./customer-service";
import type { WhatsAppContact } from "./whatsapp";

export const storefrontContacts = cache(async () => {
  const [customerService, whatsapp] = await Promise.all([
    backend<CustomerServiceContact>("storefront/customer-service").catch(
      () => null,
    ),
    backend<WhatsAppContact>("storefront/whatsapp").catch(() => null),
  ]);

  return {
    customerService: customerService?.data ?? null,
    whatsapp: whatsapp?.data ?? null,
  };
});
