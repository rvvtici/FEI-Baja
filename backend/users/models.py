from django.db import models
from django.contrib.auth.models import AbstractUser
from .managers import CustomUserManager
from .roles import ADMIN, MEMBER

# Some kinds of projects may have authentication requirements for which Django’s built-in User model 
# is not always appropriate. For instance, on some sites it makes more sense to use an email address 
# as your identification token instead of a username

#isso é capaz de customizar o login e capacitar ele utilizando ou email ou user.

class CustomUser(AbstractUser):
    USERNAME_FIELD = 'email'
    email = models.EmailField(unique=True)
    # Pendente: is_active=False e is_pending=True. Desativado: is_active=False e is_pending=False.
    is_pending = models.BooleanField("aguardando aprovação", default=False)
    REQUIRED_FIELDS = ['username']

    objects = CustomUserManager()

    class Meta(AbstractUser.Meta):
        permissions = [("manage_users", "Pode alterar o papel dos usuários")]

    # senha provisória definida por um admin: precisa ser trocada antes de usar o sistema
    must_change_password = models.BooleanField("precisa trocar a senha", default=False)

    def save(self, *args, **kwargs):
        # quem foi ativado (inclusive pelo Django admin) deixa de ser pendente
        if self.is_active:
            self.is_pending = False
        super().save(*args, **kwargs)

    @property
    def status(self):
        if self.is_active:
            return "active"
        return "pending" if self.is_pending else "disabled"

    @property
    def is_admin(self):
        return self.is_superuser or any(g.name == ADMIN for g in self.groups.all())

    @property
    def role(self):
        return ADMIN if self.is_admin else MEMBER