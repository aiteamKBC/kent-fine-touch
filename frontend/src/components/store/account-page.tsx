import type { Locale } from "@/lib/model";
import { AccountArea, type Address, type Customer, type Order } from "./account";
import styles from "./account.module.css";

const titles: Record<string, [string, string]> = {
  login: ["تسجيل الدخول", "Sign in"],
  register: ["إنشاء حساب", "Create an account"],
  "forgot-password": ["نسيت كلمة المرور", "Forgot password"],
  checkout: ["إتمام الطلب", "Checkout"],
  "order-confirmation": ["تأكيد الطلب", "Order confirmation"],
  tracking: ["طلباتي", "My orders"],
  account: ["حسابي", "My account"],
};

// Page frame shared by the customer pages (same structure as the other
// supporting pages).
export function AccountShell({
  locale,
  page,
  accountTheme = false,
  profile = false,
  children,
}: {
  locale: Locale;
  page: string;
  accountTheme?: boolean;
  profile?: boolean;
  children: React.ReactNode;
}) {
  const auth = page === "forgot-password";
  const checkout = page === "checkout";
  const orders = page === "orders" || page === "account";
  const ar = locale === "ar";
  if (page === "login" || page === "register") {
    // Sign-in and registration: a light wall with leaf shadows, the form in
    // the middle.
    const login = page === "login";
    return (
      <section
        className={`${styles.accessPage} ${styles.loginPage} ${login ? "" : styles.registerPage}`}
      >
        <div className={`login-card ${styles.accessCard} ${styles.loginCard}`}>
          <h1>
            {login
              ? ar
                ? "أهلًا بعودتك"
                : "Welcome back"
              : titles[page][ar ? 0 : 1]}
          </h1>
          <p className={styles.loginLead}>
            {login
              ? ar
                ? "سجّل دخولك لمتابعة طلباتك ومشترياتك"
                : "Sign in to follow your orders and purchases"
              : ar
                ? "أنشئ حسابك لمتابعة طلباتك ومشترياتك"
                : "Create your account to follow your orders and purchases"}
          </p>
          {children}
        </div>
      </section>
    );
  }
  // Checkout and its confirmation: a progress strip instead of the page
  // heading (the confirmation carries its own thank-you heading).
  const confirmation = page === "order-confirmation";
  if (checkout || confirmation) {
    const steps = ar
      ? ["السلة", "إتمام الطلب", "التأكيد"]
      : ["Bag", "Checkout", "Confirmation"];
    const current = checkout ? 1 : 2;
    const progress = (
      <ol className={styles.progress} aria-label={ar ? "الخطوات" : "Steps"}>
        {steps.map((step, index) => (
          <li
            key={step}
            className={
              index === current
                ? styles.progressOn
                : index < current
                  ? styles.progressDone
                  : undefined
            }
            aria-current={index === current ? "step" : undefined}
          >
            <span className={styles.progressDot} />
            {step}
          </li>
        ))}
      </ol>
    );
    return (
      <section
        className={`container section supporting-page ${styles.checkoutPage}`}
      >
        <div
          className={`${styles.checkoutTop} ${confirmation ? styles.progressOnly : ""}`}
        >
          {checkout && (
            <div>
              <h1>{ar ? "إتمام الطلب" : "Checkout"}</h1>
              <p>
                {ar
                  ? "راجع بياناتك وأكّد طلبك."
                  : "Review your details and place your order."}
              </p>
            </div>
          )}
          {progress}
        </div>
        {children}
      </section>
    );
  }
  return (
    <section
      className={`container section supporting-page ${auth ? styles.authPage : orders ? `${styles.ordersPage} ${page === "account" ? styles.accountPage : ""}` : ""} ${accountTheme ? styles.accountTheme : ""} ${profile ? styles.profilePage : ""}`}
    >
      {!orders && (
        <div className={`catalog-heading ${auth ? styles.flowHeading : ""}`}>
          {!auth && <span className="eyebrow orange">KENT FINE TOUCH</span>}
          <h1>{titles[page]?.[locale === "ar" ? 0 : 1]}</h1>
        </div>
      )}
      {children}
    </section>
  );
}

export type AccountData = {
  customer: Customer;
  addresses: Address[];
  orders: Order[];
};

// Signed-in account area (the page's loader sends signed-out visitors to
// the sign-in page).
export function AccountPage({
  locale,
  tab,
  data,
}: {
  locale: Locale;
  tab: "profile" | "addresses" | "orders";
  data: AccountData;
}) {
  return (
    <AccountShell
      locale={locale}
      page={tab === "orders" ? "orders" : "account"}
      accountTheme
      profile={tab === "profile"}
    >
      <AccountArea locale={locale} tab={tab} {...data} />
    </AccountShell>
  );
}
