from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm

from .models import CustomUser


# Os formulários padrão apontam para auth.User; aqui precisam apontar para o CustomUser
class CustomUserCreationForm(AdminUserCreationForm):
    class Meta(AdminUserCreationForm.Meta):
        model = CustomUser
        fields = ("email", "username", "first_name", "last_name")


class CustomUserChangeForm(UserChangeForm):
    class Meta(UserChangeForm.Meta):
        model = CustomUser


# UserAdmin (e não ModelAdmin) para que a senha seja sempre gravada com hash
@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    add_form = CustomUserCreationForm
    form = CustomUserChangeForm
    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": (
                "email", "username", "first_name", "last_name",
                "usable_password", "password1", "password2",
            ),
        }),
    )
    fieldsets = UserAdmin.fieldsets + (("Cadastro", {"fields": ("is_pending", "must_change_password")}),)
    list_display = ("email", "username", "first_name", "last_name", "is_active", "is_pending", "is_staff")
    list_filter = UserAdmin.list_filter + ("is_pending",)
    ordering = ("email",)
