"""Consistent bilingual-friendly JSON errors: {"error": ..., "code": ...}."""

from rest_framework.views import exception_handler as drf_handler


def exception_handler(exc, context):
    response = drf_handler(exc, context)
    if response is None:
        return None
    detail = response.data
    if isinstance(detail, dict) and "detail" in detail and len(detail) == 1:
        message = str(detail["detail"])
        fields = None
    else:
        message = "Invalid request / طلب غير صالح"
        fields = detail
    body = {"error": message, "code": getattr(exc, "default_code", "error")}
    if fields is not None:
        body["fields"] = fields
    response.data = body
    return response
