export type CustomerServiceSettings = {
  phone: string;
  email: string;
};

export type CustomerServiceContact = CustomerServiceSettings & {
  phoneHref: string;
  emailHref: string;
};
