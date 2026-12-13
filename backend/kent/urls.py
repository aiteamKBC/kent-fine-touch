from django.conf import settings
from django.contrib import admin
from django.urls import path

from accounts import api as accounts
from accounts import staff

from catalog import api as catalog
from catalog import customer_service, home_video, reviews, social_links, whatsapp
from commerce import api as commerce
from commerce import bag, history, messages, payment_api

admin.site.site_header = "Kent Fine Touch · الإدارة الفنية"
admin.site.site_title = "Kent Fine Touch"
admin.site.index_title = "للمدير العام فقط"

urlpatterns = [
    path(settings.KENT_ADMIN_PATH, admin.site.urls),
    path("api/v1/staff/login", accounts.login),
    path("api/v1/staff/me", accounts.me),
    # Staff management (Super Admin) and invitations
    path("api/v1/staff", staff.members),
    path("api/v1/staff/invitations", staff.invite),
    path("api/v1/staff/invitations/<int:pk>/revoke", staff.revoke),
    path("api/v1/staff/members/<int:pk>", staff.member),
    path("api/v1/staff/me/password", staff.my_password),
    path("api/v1/staff/invite/<str:token>", staff.invitation),
    path("api/v1/staff/invite/<str:token>/accept", staff.accept),
    path("api/v1/health", catalog.health),
    path("api/v1/products", catalog.product_list),
    path("api/v1/products/<str:product_id>", catalog.product_detail),
    path("api/v1/collections", catalog.collection_list),
    path("api/v1/collections/<str:key>", catalog.collection_detail),
    path("api/v1/audit", catalog.audit_list),
    path("api/v1/storefront/whatsapp", whatsapp.storefront_contact),
    path("api/v1/whatsapp/settings", whatsapp.settings),
    path("api/v1/storefront/customer-service", customer_service.storefront_contact),
    path("api/v1/customer-service/settings", customer_service.settings),
    path("api/v1/storefront/social-links", social_links.storefront_links),
    path("api/v1/social-links/settings", social_links.settings),
    path("api/v1/storefront/reviews", reviews.storefront_reviews),
    path("api/v1/reviews", reviews.reviews),
    path("api/v1/reviews/settings", reviews.settings),
    path("api/v1/reviews/<int:pk>", reviews.review),
    path("api/v1/reviews/<int:pk>/move", reviews.move),
    path("api/v1/storefront/home-video", home_video.storefront_video),
    path("api/v1/home-video", home_video.settings),
    # Customers and checkout
    path("api/v1/checkout/options", commerce.checkout_options),
    path("api/v1/customers/register", commerce.register),
    path("api/v1/customers/login", commerce.login),
    path("api/v1/customers/codes", commerce.email_codes_status),
    path("api/v1/customers/verify", commerce.verify_email),
    path("api/v1/customers/verify/resend", commerce.resend_verification),
    path("api/v1/customers/password/forgot", commerce.forgot_password),
    path("api/v1/customers/password/reset", commerce.reset_password),
    path("api/v1/customers/google", commerce.google_status),
    path("api/v1/customers/google/start", commerce.google_start),
    path("api/v1/customers/google/callback", commerce.google_callback),
    path("api/v1/customers/google/pending", commerce.google_pending),
    path("api/v1/customers/google/complete", commerce.google_complete),
    path("api/v1/customers/me", commerce.me),
    path("api/v1/customers/me/password", commerce.change_password),
    path("api/v1/customers/me/addresses", commerce.addresses),
    path("api/v1/customers/me/addresses/<int:address_id>", commerce.address_detail),
    path("api/v1/customers/me/orders", commerce.my_orders),
    path("api/v1/customers/me/orders/<int:number>", commerce.my_order),
    path("api/v1/customers/me/bag", bag.saved_bag),
    path("api/v1/checkout", commerce.checkout),
    path("api/v1/paymob/webhook", payment_api.paymob_webhook),
    path("api/v1/paymob/resume/<int:number>", payment_api.resume_paymob),
    # Staff
    path("api/v1/orders", commerce.staff_orders),
    path("api/v1/orders/summary", bag.orders_summary),
    path("api/v1/orders/<int:number>", commerce.staff_order),
    path("api/v1/orders/<int:number>/status", commerce.staff_order_status),
    path("api/v1/orders/<int:number>/delete", commerce.staff_order_delete),
    path("api/v1/orders/<int:number>/archive", commerce.staff_order_archive),
    path("api/v1/orders/<int:number>/paid", commerce.staff_order_paid),
    path("api/v1/payments", payment_api.staff_payments),
    path("api/v1/customers", commerce.staff_customers),
    path("api/v1/customers/<uuid:customer_id>", commerce.staff_customer),
    path("api/v1/customers/<uuid:customer_id>/delete", commerce.staff_customer_delete),
    path("api/v1/customers/<uuid:customer_id>/password", commerce.staff_customer_password),
    path("api/v1/contact", messages.send),
    path("api/v1/messages", messages.staff_list),
    path("api/v1/messages/<int:pk>", messages.staff_message),
    # History (sales computed from recorded orders)
    path("api/v1/history/transactions", history.transactions),
    path("api/v1/history/customers", history.customers),
    path("api/v1/history/products", history.products),
]
