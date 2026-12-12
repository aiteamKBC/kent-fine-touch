import type { Locale } from "./model";

export type WhatsAppSettings = {
  enabled: boolean;
  phone: string;
  messageAr: string;
  messageEn: string;
};

export type WhatsAppContact = {
  enabled: boolean;
  links: Record<Locale, string> | null;
};
