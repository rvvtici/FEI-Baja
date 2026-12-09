from django.conf import settings
from django.http import JsonResponse

SAFE_METHODS = ("GET", "HEAD", "OPTIONS", "TRACE")


class ApiOriginCheckMiddleware:
    """
    Proteção contra CSRF na API, que se autentica por cookie e não usa o token do Django
    (o front está em outro domínio e não conseguiria lê-lo).
    O navegador sempre envia Origin em escritas vindas de outro site, e a página não o falsifica.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        origin = request.headers.get("Origin")
        if origin and request.method not in SAFE_METHODS and request.path.startswith("/api/"):
            same_origin = f"{request.scheme}://{request.get_host()}"
            if origin != same_origin and origin not in settings.CORS_ALLOWED_ORIGINS:
                return JsonResponse({"error": "origem não permitida"}, status=403)
        return self.get_response(request)
