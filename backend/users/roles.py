from django.apps import apps
from django.contrib.auth.management import create_permissions
from django.contrib.auth.models import Group, Permission
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.crypto import get_random_string
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

# Admin fixo (superuser) não pode ter o papel alterado. O papel dele é sempre Admin.
ADMIN = "Admin"
MEMBER = "Membro"
ROLES = (ADMIN, MEMBER)

ADMIN_PERMISSIONS = [
    "stock.add_item",
    "stock.change_item",
    "stock.delete_item",
    "stock.add_category",
    "stock.change_category",
    "stock.delete_category",
    "stock.view_logs",
    "stock.manage_labels",
    "users.manage_users",
]


class RoleChangeRefused(Exception):
    pass


class AccountChangeRefused(Exception):
    pass


def ensure_role_groups(**kwargs):
    # create_permissions é necessário para que as permissões de cada app sejam criadas antes de adicioná-las ao grupo Admin
    for app_label in ("stock", "users"):
        create_permissions(apps.get_app_config(app_label), verbosity=0)

    admin_group, _ = Group.objects.get_or_create(name=ADMIN)
    Group.objects.get_or_create(name=MEMBER)

    for perm in ADMIN_PERMISSIONS:
        app_label, codename = perm.split(".")
        admin_group.permissions.add(
            Permission.objects.get(content_type__app_label=app_label, codename=codename)
        )


def add_new_user_to_members(sender, instance, created, raw=False, **kwargs):
    # post_save: todo usuário novo (exceto superuser) começa como Membro
    if created and not raw and not instance.is_superuser:
        member_group, _ = Group.objects.get_or_create(name=MEMBER)
        instance.groups.add(member_group)


def set_role(user, role, acting_user):
    if role not in ROLES:
        raise ValidationError(f"Papel inválido: {role}. Use {' ou '.join(ROLES)}")
    if user.is_superuser:
        raise RoleChangeRefused("O Admin fixo não pode ter o papel alterado")
    if user.pk == acting_user.pk:
        raise RoleChangeRefused("Você não pode alterar o próprio papel")

    with transaction.atomic():
        user.groups.set([Group.objects.get(name=role)])


def _require_status(user, *allowed):
    if user.status not in allowed:
        raise AccountChangeRefused("Ação não permitida para a situação atual desta conta")


def end_sessions(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


def reset_password(user, acting_user):
    """Define uma senha provisória e a devolve, para o admin repassar ao usuário."""
    if user.is_superuser:
        raise AccountChangeRefused("A senha do Admin fixo só pode ser redefinida pelo Django admin")
    if user.pk == acting_user.pk:
        raise AccountChangeRefused("Para a própria conta, use a opção de alterar senha")
    _require_status(user, "active")

    # sem caracteres que se confundem (0/O, 1/l/I), porque a senha é repassada à mão
    password = get_random_string(12, "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789")
    with transaction.atomic():
        user.set_password(password)
        user.must_change_password = True
        user.save()
        end_sessions(user)
    return password


def approve_user(user):
    _require_status(user, "pending")
    user.is_active = True
    user.save()


def reject_user(user):
    # só pedidos pendentes são apagados: eles nunca entraram, então não têm histórico
    _require_status(user, "pending")
    user.delete()


def deactivate_user(user, acting_user):
    # desativa em vez de apagar, para preservar o histórico de movimentações
    if user.is_superuser:
        raise AccountChangeRefused("O Admin fixo não pode ser desativado")
    if user.pk == acting_user.pk:
        raise AccountChangeRefused("Você não pode desativar a própria conta")
    _require_status(user, "active")

    with transaction.atomic():
        user.is_active = False
        user.save()
        # encerra as sessões, para não voltarem a valer numa reativação
        end_sessions(user)


def reactivate_user(user):
    _require_status(user, "disabled")
    user.is_active = True
    user.save()
