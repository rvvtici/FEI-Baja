from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from .models import CustomUser
from .roles import ADMIN, MEMBER, RoleChangeRefused, set_role


class RoleTests(TestCase):
    # setUp cria 3 usuários: um superuser fixo, um admin e um membro
    def setUp(self):
        self.fixed_admin = CustomUser.objects.create_superuser("root@baja.com", "senha123", username="root")
        self.admin = CustomUser.objects.create_user("admin@baja.com", "senha123", username="admin")
        self.user = CustomUser.objects.create_user("membro@baja.com", "senha123", username="membro")
        set_role(self.admin, ADMIN, acting_user=self.fixed_admin)

    def test_admin_group_has_view_logs_after_migrate(self):
        admin_group = Group.objects.get(name=ADMIN)
        self.assertTrue(admin_group.permissions.filter(content_type__app_label="stock", codename="view_logs").exists())
        self.assertTrue(Group.objects.filter(name=MEMBER).exists())
    
    def test_new_user_lands_in_membro(self):
        self.assertEqual(list(self.user.groups.values_list("name", flat=True)), [MEMBER])
        self.assertEqual(self.user.role, MEMBER)
        self.assertFalse(self.user.has_perm("stock.add_item"))
        self.assertFalse(self.user.has_perm("stock.view_logs"))

    def test_superuser_does_not_get_membro(self):
        self.assertFalse(self.fixed_admin.groups.exists())
        self.assertEqual(self.fixed_admin.role, ADMIN)

    def test_promote_and_demote(self):
        set_role(self.user, ADMIN, acting_user=self.admin)
        user = CustomUser.objects.get(pk=self.user.pk)  # evita o cache de permissões
        self.assertEqual(user.role, ADMIN)
        self.assertTrue(user.has_perm("stock.add_item"))
        self.assertTrue(user.has_perm("stock.view_logs"))

        set_role(user, MEMBER, acting_user=self.admin)
        user = CustomUser.objects.get(pk=self.user.pk)
        self.assertEqual(list(user.groups.values_list("name", flat=True)), [MEMBER])

    def test_set_role_refusals(self):
        with self.assertRaises(ValidationError):
            set_role(self.user, "chefe", acting_user=self.admin)
        with self.assertRaises(RoleChangeRefused):
            set_role(self.fixed_admin, MEMBER, acting_user=self.admin)
        with self.assertRaises(RoleChangeRefused):
            set_role(self.admin, MEMBER, acting_user=self.admin)


class RoleApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.fixed_admin = CustomUser.objects.create_superuser("root@baja.com", "senha123", username="root")
        self.admin = CustomUser.objects.create_user("admin@baja.com", "senha123", username="admin")
        self.member = CustomUser.objects.create_user("membro@baja.com", "senha123", username="membro")
        set_role(self.admin, ADMIN, acting_user=self.fixed_admin)

    def test_register_assigns_member(self):
        resp = self.client.post("/api/users/register/", {
            "email": "novo@baja.com", "username": "novo", "password": "Chassi-Tubular-42",
            "first_name": "Novo", "last_name": "Membro",
        })
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(CustomUser.objects.get(email="novo@baja.com").role, MEMBER)

    def test_user_info_flags(self):
        self.client.force_authenticate(self.member)
        data = self.client.get("/api/users/user-info/").json()
        self.assertEqual(data["role"], MEMBER)
        self.assertFalse(data["is_fixed_admin"])
        self.assertFalse(data["can_register_items"])
        self.assertFalse(data["can_view_logs"])
        self.assertFalse(data["can_manage_users"])

        self.client.force_authenticate(self.admin)
        data = self.client.get("/api/users/user-info/").json()
        self.assertEqual(data["role"], ADMIN)
        self.assertTrue(data["can_manage_users"])

    def test_member_gets_403_on_user_endpoints(self):
        self.client.force_authenticate(self.member)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        resp = self.client.patch(f"/api/users/{self.member.pk}/role/", {"role": ADMIN})
        self.assertEqual(resp.status_code, 403)

    def test_admin_lists_users_with_flags(self):
        self.client.force_authenticate(self.admin)
        users = {u["username"]: u for u in self.client.get("/api/users/").json()}
        self.assertEqual(len(users), 3)
        self.assertTrue(users["root"]["is_fixed_admin"])
        self.assertTrue(users["admin"]["is_self"])
        self.assertFalse(users["membro"]["is_self"])

    def test_admin_can_change_other_role(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.patch(f"/api/users/{self.member.pk}/role/", {"role": ADMIN})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["role"], ADMIN)

    def test_admin_refused_on_superuser_and_self(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.patch(f"/api/users/{self.fixed_admin.pk}/role/", {"role": MEMBER})
        self.assertEqual(resp.status_code, 403)
        resp = self.client.patch(f"/api/users/{self.admin.pk}/role/", {"role": MEMBER})
        self.assertEqual(resp.status_code, 403)

    def test_invalid_role(self):
        self.client.force_authenticate(self.admin)
        resp = self.client.patch(f"/api/users/{self.member.pk}/role/", {"role": "chefe"})
        self.assertEqual(resp.status_code, 400)

    def test_register_refuses_weak_password(self):
        # curta, comum, só números e igual ao usuário
        for password in ("abc12", "password", "8350174926", "bernardosouza"):
            with self.subTest(password=password):
                resp = self.client.post("/api/users/register/", {
                    "email": "novo@baja.com", "username": "bernardosouza", "password": password,
                    "first_name": "Bernardo", "last_name": "Souza",
                })
                self.assertEqual(resp.status_code, 400)
                self.assertIn("password", resp.json())
        self.assertFalse(CustomUser.objects.filter(email="novo@baja.com").exists())


class UserAdminTests(TestCase):
    def setUp(self):
        root = CustomUser.objects.create_superuser("root@baja.com", "senha123", username="root")
        self.client.force_login(root)

    def test_user_created_in_admin_has_hashed_password(self):
        resp = self.client.post("/admin/users/customuser/add/", {
            "email": "novo@baja.com", "username": "novo", "first_name": "Novo", "last_name": "Membro",
            "usable_password": "true", "password1": "Chassi-Tubular-42", "password2": "Chassi-Tubular-42",
        })
        self.assertEqual(resp.status_code, 302)
        user = CustomUser.objects.get(email="novo@baja.com")
        self.assertNotEqual(user.password, "Chassi-Tubular-42")
        self.assertTrue(user.check_password("Chassi-Tubular-42"))

    def test_change_page_does_not_edit_password_directly(self):
        user = CustomUser.objects.create_user("novo@baja.com", "Chassi-Tubular-42", username="novo")
        resp = self.client.get(f"/admin/users/customuser/{user.pk}/change/")
        self.assertEqual(resp.status_code, 200)
        self.assertNotContains(resp, 'name="password"')


class ApprovalTests(TestCase):
    PASSWORD = "Chassi-Tubular-42"

    def setUp(self):
        self.client = APIClient()
        self.fixed_admin = CustomUser.objects.create_superuser("root@baja.com", self.PASSWORD, username="root")
        self.admin = CustomUser.objects.create_user("admin@baja.com", self.PASSWORD, username="admin")
        self.member = CustomUser.objects.create_user("membro@baja.com", self.PASSWORD, username="membro")
        set_role(self.admin, ADMIN, acting_user=self.fixed_admin)

    def register(self):
        resp = self.client.post("/api/users/register/", {
            "email": "novo@baja.com", "username": "novo", "password": self.PASSWORD,
            "first_name": "Novo", "last_name": "Membro",
        })
        self.assertEqual(resp.status_code, 201)
        return CustomUser.objects.get(username="novo")

    def login(self, identifier, password=PASSWORD):
        return APIClient().post("/api/users/login/", {"identifier": identifier, "password": password})

    def act(self, user, name, as_user=None):
        self.client.force_authenticate(as_user or self.admin)
        return self.client.post(f"/api/users/{user.pk}/{name}/")

    def test_register_creates_pending_account_without_access(self):
        user = self.register()
        self.assertEqual(user.status, "pending")

        resp = self.login("novo")
        self.assertEqual(resp.status_code, 400)
        self.assertIn("pending", resp.json())
        self.assertNotIn("access_token", resp.cookies)
        # com a senha errada não revela que o cadastro existe
        self.assertNotIn("pending", self.login("novo", "outra-senha-99").json())

    def test_approve(self):
        user = self.register()
        resp = self.act(user, "approve")
        self.assertEqual(resp.json()["status"], "active")
        self.assertEqual(self.login("novo").status_code, 200)

    def test_reject_deletes_only_pending(self):
        user = self.register()
        self.assertEqual(self.act(user, "reject").status_code, 204)
        self.assertFalse(CustomUser.objects.filter(pk=user.pk).exists())
        self.assertEqual(self.act(self.member, "reject").status_code, 403)

    def test_deactivate_ends_session_and_reactivate_requires_new_login(self):
        session = APIClient()
        session.post("/api/users/login/", {"identifier": "membro", "password": self.PASSWORD})
        self.assertEqual(session.get("/api/users/user-info/").status_code, 200)

        self.assertEqual(self.act(self.member, "deactivate").json()["status"], "disabled")
        self.assertEqual(session.get("/api/users/user-info/").status_code, 401)
        self.assertEqual(session.post("/api/users/token/refresh/").status_code, 401)
        self.assertNotIn("pending", self.login("membro").json())

        self.assertEqual(self.act(self.member, "reactivate").json()["status"], "active")
        self.assertEqual(session.post("/api/users/token/refresh/").status_code, 401)
        self.assertEqual(self.login("membro").status_code, 200)

    def test_refusals(self):
        self.assertEqual(self.act(self.fixed_admin, "deactivate").status_code, 403)
        self.assertEqual(self.act(self.admin, "deactivate").status_code, 403)
        self.assertEqual(self.act(self.member, "approve").status_code, 403)
        user = self.register()
        self.assertEqual(self.act(user, "reactivate").status_code, 403)
        resp = self.client.patch(f"/api/users/{user.pk}/role/", {"role": ADMIN})
        self.assertEqual(resp.status_code, 403)

    def test_member_cannot_manage_accounts(self):
        user = self.register()
        for name in ("approve", "reject", "deactivate", "reactivate"):
            with self.subTest(name=name):
                self.assertEqual(self.act(user, name, as_user=self.member).status_code, 403)

    def test_activating_in_django_admin_clears_pending(self):
        user = self.register()
        user.is_active = True
        user.save()
        self.assertFalse(user.is_pending)
