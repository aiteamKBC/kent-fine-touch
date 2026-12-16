// Browser tab titles on moves inside the app. The same titles Django writes
// into the page when it is opened directly (backend/web/seo.py).
const site = "Kent Fine Touch";
const titles: Record<string, string> = {
  home: "أطقم مكتب وإكسسوارات وكريستال",
  products: "جميع المنتجات",
  "office-sets": "أطقم المكتب",
  accessories: "إكسسوارات المكتب",
  crystal: "ستاندات الكريستال",
  about: "حكاية كِنت",
  contact: "تواصل معنا",
  faq: "الأسئلة الشائعة",
  cart: "حقيبة التسوق",
  search: "بحث",
  account: "حسابي",
  login: "تسجيل الدخول",
  register: "إنشاء حساب",
  "forgot-password": "نسيت كلمة المرور",
  "reset-password": "تعيين كلمة مرور جديدة",
  checkout: "إتمام الطلب",
  "order-confirmation": "تأكيد الطلب",
  tracking: "تتبع الطلب",
  returns: "الاستبدال والاسترجاع",
  policies: "السياسات",
};

export function pageTitle(page: string, name?: string) {
  const title = page === "product" ? name : titles[page];
  return title ? `${title} | ${site}` : site;
}
