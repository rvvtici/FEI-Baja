from django.conf import settings
from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.generics import RetrieveUpdateAPIView, CreateAPIView, ListAPIView
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from .models import CustomUser
from .permissions import CanManageUsers
from .roles import (
    AccountChangeRefused, RoleChangeRefused, approve_user, deactivate_user, reactivate_user,
    end_sessions, reject_user, reset_password, set_role,
)
from .serializers import (
    CustomUserSerializer,
    RegisterUserSerializer,
    LoginUserSerializer,
    UserListSerializer,
    UserRoleSerializer,
    ChangePasswordSerializer,
)
from .throttles import LoginThrottle, RegisterThrottle

ACCESS_MAX_AGE = 60 * 5
REFRESH_MAX_AGE = 60 * 60 * 24 * 30


def _cookie_kwargs():
    return {
        "httponly": True,
        "secure": not settings.DEBUG,
        "samesite": "Lax" if settings.DEBUG else "None",
        "path": "/",
    }


# NOVO
def _delete_cookie(response, name):
    response.set_cookie(
        name, "", max_age=0, expires="Thu, 01 Jan 1970 00:00:00 GMT",
        **_cookie_kwargs(),
    )


# NOVO
def _access_from_refresh(refresh):
    access = refresh.access_token
    access["refresh_jti"] = refresh["jti"]  # liga o access ao refresh
    return str(access)


def _set_session_cookies(response, user):
    refresh = RefreshToken.for_user(user)
    response.set_cookie("access_token", _access_from_refresh(refresh), max_age=ACCESS_MAX_AGE, **_cookie_kwargs())
    response.set_cookie("refresh_token", str(refresh), max_age=REFRESH_MAX_AGE, **_cookie_kwargs())
    return response


class ChangePasswordView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.must_change_password = False
        user.save()
        # derruba as outras sessões e abre uma nova para quem acabou de trocar
        end_sessions(user)
        return _set_session_cookies(Response({"message": "senha alterada"}), user)


class UserPasswordResetView(APIView):
    permission_classes = (IsAuthenticated, CanManageUsers)

    def post(self, request, pk):
        user = get_object_or_404(CustomUser, pk=pk)
        try:
            password = reset_password(user, acting_user=request.user)
        except AccountChangeRefused as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)
        return Response({"temporary_password": password})


class UserInfoView(RetrieveUpdateAPIView):
    permission_classes = (IsAuthenticated,)
    serializer_class = CustomUserSerializer

    def get_object(self):
        return self.request.user


class UserRegistrationView(CreateAPIView):
    serializer_class = RegisterUserSerializer
    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (RegisterThrottle,)

class LoginView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (LoginThrottle,)

    def post(self, request):
        serializer = LoginUserSerializer(data=request.data, context={"request": request})

        if serializer.is_valid():
            user = serializer.validated_data["user"]
            response = Response(
                {"user": CustomUserSerializer(user).data},
                status=status.HTTP_200_OK,
            )
            return _set_session_cookies(response, user)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LogoutView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        refresh_token = request.COOKIES.get("refresh_token")
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except TokenError:
                pass

        response = Response({"message": "successfully logged out"}, status=status.HTTP_200_OK)
        _delete_cookie(response, "access_token")   # MUDOU
        _delete_cookie(response, "refresh_token")  # MUDOU
        return response


class UserListView(ListAPIView):
    permission_classes = (IsAuthenticated, CanManageUsers)
    serializer_class = UserListSerializer
    queryset = CustomUser.objects.prefetch_related("groups").order_by("username")


class UserRoleUpdateView(APIView):
    permission_classes = (IsAuthenticated, CanManageUsers)

    def patch(self, request, pk):
        user = get_object_or_404(CustomUser, pk=pk)
        if not user.is_active:
            return Response({"error": "Só contas ativas podem ter o papel alterado"}, status=status.HTTP_403_FORBIDDEN)
        serializer = UserRoleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            set_role(user, serializer.validated_data["role"], acting_user=request.user)
        except ValidationError as e:
            return Response({"error": e.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        except RoleChangeRefused as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)

        return Response(UserListSerializer(user, context={"request": request}).data, status=status.HTTP_200_OK)


class UserAccountActionView(APIView):
    """POST /api/users/<pk>/<ação>/, com a ação definida na rota."""
    permission_classes = (IsAuthenticated, CanManageUsers)
    account_action = None

    def post(self, request, pk):
        user = get_object_or_404(CustomUser, pk=pk)
        try:
            if self.account_action == "approve":
                approve_user(user)
            elif self.account_action == "reject":
                reject_user(user)
                return Response(status=status.HTTP_204_NO_CONTENT)
            elif self.account_action == "deactivate":
                deactivate_user(user, acting_user=request.user)
            else:
                reactivate_user(user)
        except AccountChangeRefused as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)

        return Response(UserListSerializer(user, context={"request": request}).data, status=status.HTTP_200_OK)


class CookieTokenRefreshView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        refresh_token = request.COOKIES.get("refresh_token")
        if not refresh_token:
            return Response({"error": "refresh token not provided"}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            refresh = RefreshToken(refresh_token)
            refresh.check_blacklist()
            if not CustomUser.objects.filter(pk=refresh["user_id"], is_active=True).exists():
                return Response({"error": "inactive account"}, status=status.HTTP_401_UNAUTHORIZED)
            access_token = _access_from_refresh(refresh)  
        except TokenError:
            return Response({"error": "invalid token"}, status=status.HTTP_401_UNAUTHORIZED)

        response = Response({"message": "access token refreshed successfully"}, status=status.HTTP_200_OK)
        response.set_cookie("access_token", access_token, max_age=ACCESS_MAX_AGE, **_cookie_kwargs())
        return response