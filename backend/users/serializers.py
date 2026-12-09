from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework import serializers
from rest_framework.serializers import ModelSerializer

from .backends import find_user
from .models import CustomUser
from .roles import ROLES


def validate_username_without_at(value):
    # o login aceita e-mail ou usuário: um usuário com @ poderia se passar por e-mail
    if "@" in value:
        raise serializers.ValidationError("O username não pode conter @")
    return value


def check_password_strength(password, user, field):
    try:
        validate_password(password, user)
    except ValidationError as e:
        raise serializers.ValidationError({field: e.messages})


class CustomUserSerializer(ModelSerializer):
    role = serializers.CharField(read_only=True)
    is_fixed_admin = serializers.BooleanField(source="is_superuser", read_only=True)
    can_register_items = serializers.SerializerMethodField()
    can_view_logs = serializers.SerializerMethodField()
    can_manage_users = serializers.SerializerMethodField()
    can_manage_labels = serializers.SerializerMethodField()

    class Meta:
        model = CustomUser
        fields = (
            "id", "email", "username", "first_name", "last_name", "role", "is_fixed_admin",
            "can_register_items", "can_view_logs", "can_manage_users", "can_manage_labels",
            "must_change_password",
        )
        read_only_fields = ("must_change_password",)

    def validate_username(self, value):
        return validate_username_without_at(value)

    def get_can_manage_labels(self, obj):
        return obj.has_perm("stock.manage_labels")

    def get_can_register_items(self, obj):
        return obj.has_perm("stock.add_item")

    def get_can_view_logs(self, obj):
        return obj.has_perm("stock.view_logs")

    def get_can_manage_users(self, obj):
        return obj.has_perm("users.manage_users")


class UserListSerializer(CustomUserSerializer):
    is_self = serializers.SerializerMethodField()

    class Meta(CustomUserSerializer.Meta):
        fields = CustomUserSerializer.Meta.fields + ("is_self", "status", "date_joined")

    def get_is_self(self, obj):
        return obj.pk == self.context["request"].user.pk


class UserRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=ROLES)


class RegisterUserSerializer(ModelSerializer):
    class Meta:
        model = CustomUser
        fields = ("email", "username", "first_name", "last_name", "password")
        extra_kwargs = {
            "password": {"write_only": True},
            "first_name": {"required": True, "allow_blank": False},
            "last_name": {"required": True, "allow_blank": False},
        }
    def validate_username(self, value):
        return validate_username_without_at(value)

    def validate(self, data):
        # passa o usuário (ainda não salvo) para recusar senha parecida com os dados dele
        user = CustomUser(**{k: v for k, v in data.items() if k != "password"})
        check_password_strength(data["password"], user, "password")
        return data

    def create(self, validated_data):
        return CustomUser.objects.create_user(**validated_data, is_active=False, is_pending=True)


class LoginUserSerializer(serializers.Serializer):
    identifier = serializers.CharField()  # email ou username
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        user = authenticate(
            request=self.context.get("request"),
            username=data["identifier"],
            password=data["password"],
        )
        if user is None or not user.is_active:
            # só avisa que está pendente a quem acertou a senha
            pending = find_user(data["identifier"])
            if pending and pending.is_pending and pending.check_password(data["password"]):
                raise serializers.ValidationError(
                    {"pending": "Seu cadastro está aguardando aprovação de um administrador"}
                )
            raise serializers.ValidationError("Credenciais incorretas")
        data["user"] = user
        return data


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, data):
        user = self.context["request"].user
        if not user.check_password(data["current_password"]):
            raise serializers.ValidationError({"current_password": ["Senha atual incorreta"]})
        if data["new_password"] == data["current_password"]:
            raise serializers.ValidationError({"new_password": ["A nova senha deve ser diferente da atual"]})
        check_password_strength(data["new_password"], user, "new_password")
        return data
