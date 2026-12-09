from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle


class LoginThrottle(SimpleRateThrottle):
    # por conta, e não por IP: a oficina inteira pode sair pelo mesmo IP
    scope = "login"

    def get_cache_key(self, request, view):
        identifier = str(request.data.get("identifier", "")).strip().lower()
        return self.cache_format % {"scope": self.scope, "ident": identifier[:150].replace(" ", "")}


class RegisterThrottle(AnonRateThrottle):
    scope = "register"
