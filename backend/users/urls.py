from django.urls import path
from .views import (
    UserInfoView, UserRegistrationView, LogoutView, LoginView, CookieTokenRefreshView,
    UserListView, UserRoleUpdateView, UserAccountActionView,
    ChangePasswordView, UserPasswordResetView,
)

urlpatterns = [
    path("", UserListView.as_view(), name="user-list"),
    path("<int:pk>/role/", UserRoleUpdateView.as_view(), name="user-role"),
    *[
        path(f"<int:pk>/{name}/", UserAccountActionView.as_view(account_action=name), name=f"user-{name}")
        for name in ("approve", "reject", "deactivate", "reactivate")
    ],
    path("<int:pk>/reset-password/", UserPasswordResetView.as_view(), name="user-reset-password"),
    path("change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("user-info/", UserInfoView.as_view(), name="user-info"),
    path("register/", UserRegistrationView.as_view(), name="register-user"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="token-refresh"),
    path("login/", LoginView.as_view(), name="user-login"),
    path("logout/", LogoutView.as_view(), name="user-logout"),
]
