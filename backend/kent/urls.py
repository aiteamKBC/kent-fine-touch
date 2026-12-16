import re

from django.conf import settings
from django.contrib import admin
from django.urls import path, re_path
from django.views.static import serve as static_serve

from files import views as files
from kent import api_routes
from web import pages

admin.site.site_header = "Kent Fine Touch · الإدارة الفنية"
admin.site.site_title = "Kent Fine Touch"
admin.site.index_title = "للمدير العام فقط"

urlpatterns = [
    path(settings.KENT_ADMIN_PATH, admin.site.urls),
    # The API (kent/api_routes.py).
    *api_routes.urlpatterns,
    # Product photos uploaded by staff, and the site's other file addresses.
    path("uploads/<str:name>", files.uploaded),
    path("order-files/<str:name>", files.order_file),
    path("review-images/<str:name>", files.review_image),
    path("home-videos/<str:name>", files.home_video),
    path("media/<str:name>", files.imported),
    # The React build's own files, when Django serves them (development and
    # the browser tests; OpenLiteSpeed serves them on the live site).
    *(
        [re_path(r"^(?P<path>(?:assets|brand|fonts|home)/[\w.\-/]+)$", static_serve,
                 {"document_root": settings.KENT_WEB_INDEX.parent})]
        if settings.KENT_SERVE_WEB_BUILD else []
    ),
    # Page addresses: the React app's index.html with each page's head tags.
    path("robots.txt", pages.robots),
    path("sitemap.xml", pages.sitemap),
    path("", pages.root),
    re_path(r"^en(?P<rest>/.*)?$", pages.english),
    re_path(r"^ar(?:/(?P<rest>.*))?$", pages.store),
    re_path(r"^kent_admin/?$", pages.staff_page),
    re_path(r"^kent_admin/invite/(?P<token>[^/]+)$", pages.staff_invite),
    re_path(rf"^(?!api/|static/|{re.escape(settings.KENT_ADMIN_PATH.rstrip('/'))}(?:/|$)).*$", pages.not_found),
]
