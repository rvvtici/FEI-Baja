"use client"

import { useCallback, useEffect, useState } from "react"
import { Search } from "lucide-react"
import { useCurrentUser } from "@/components/auth-guard"
import { NoPermission } from "@/components/no-permission"
import type { ManagedUser } from "@/components/types/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { apiFetch } from "@/lib/api"
import { cn } from "@/lib/utils"

const TABS = [
  { status: "pending", label: "Pendentes", empty: "Nenhum cadastro aguardando aprovação." },
  { status: "active", label: "Ativos", empty: "Nenhum usuário ativo." },
  { status: "disabled", label: "Desativados", empty: "Nenhum usuário desativado." },
] as const

type Status = ManagedUser["status"]

type Action = {
  user: ManagedUser
  path: "approve" | "reject" | "deactivate" | "reactivate" | "role" | "reset-password"
  role?: ManagedUser["role"]
}

type Confirmation = Action & { title: string; description: string; destructive?: boolean }

const fullName = (u: ManagedUser) => `${u.first_name} ${u.last_name}`.trim() || u.username

export function UsersView() {
  const { can_manage_users } = useCurrentUser()

  const [users, setUsers] = useState<ManagedUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Status>("pending")
  const [search, setSearch] = useState("")
  const [busyId, setBusyId] = useState<number | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [temporary, setTemporary] = useState<{ user: ManagedUser; password: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const resp = await apiFetch("/api/users/")
      if (!resp.ok) throw new Error()
      setUsers(await resp.json())
    } catch {
      setError("Não foi possível carregar os usuários.")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!can_manage_users) return
    const loadOnOpen = async () => {
      await load()
    }
    loadOnOpen()
  }, [can_manage_users, load])

  const run = async ({ user, path, role }: Action) => {
    setConfirmation(null)
    setError(null)
    setBusyId(user.id)
    try {
      const resp = await apiFetch(`/api/users/${user.id}/${path}/`, {
        method: path === "role" ? "PATCH" : "POST",
        body: role ? JSON.stringify({ role }) : undefined,
      })
      if (!resp.ok) {
        const data = await resp.json().catch(() => null)
        setError(data?.error ?? "Não foi possível concluir a ação.")
      } else if (path === "reset-password") {
        setTemporary({ user, password: (await resp.json()).temporary_password })
      }
      // recarrega também no erro: outro admin pode ter mudado a conta nesse meio tempo
      await load()
    } catch {
      setError("Erro de rede. Tente novamente.")
    } finally {
      setBusyId(null)
    }
  }

  if (!can_manage_users) return <NoPermission title="Usuários" />

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </div>
    )
  }

  const term = search.trim().toLowerCase()
  const visible = users.filter(
    (u) => u.status === tab && (!term || `${fullName(u)} ${u.username} ${u.email}`.toLowerCase().includes(term)),
  )

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Usuários</h1>
        <p className="text-sm text-muted-foreground">Aprove cadastros e gerencie o acesso da equipe.</p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-500">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <Button
            key={t.status}
            variant={tab === t.status ? "default" : "outline"}
            aria-pressed={tab === t.status}
            onClick={() => setTab(t.status)}
          >
            {t.label} ({users.filter((u) => u.status === t.status).length})
          </Button>
        ))}
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, usuário ou e-mail"
            aria-label="Buscar usuário"
            className="pl-8"
          />
        </div>
      </div>

      <Card>
        <CardContent>
          {visible.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {term ? "Nenhum usuário encontrado." : TABS.find((t) => t.status === tab)!.empty}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visible.map((user) => {
                const busy = busyId !== null
                // o backend recusa essas mudanças no Admin fixo e na própria conta
                const locked = user.is_fixed_admin || user.is_self
                const nextRole = user.role === "Admin" ? "Membro" : "Admin"
                return (
                  <li key={user.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {fullName(user)}
                        {user.status !== "pending" && (
                          <Badge variant={user.role === "Admin" ? "default" : "secondary"}>
                            {user.is_fixed_admin ? "Admin fixo" : user.role}
                          </Badge>
                        )}
                        {user.is_self && <Badge variant="outline">Você</Badge>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {user.username} · {user.email}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Cadastro em {new Date(user.date_joined).toLocaleDateString("pt-BR")}
                      </p>
                    </div>

                    <div className={cn("flex flex-wrap gap-2", busyId === user.id && "opacity-60")}>
                      {user.status === "pending" && (
                        <>
                          <Button disabled={busy} onClick={() => run({ user, path: "approve" })}>
                            Aprovar
                          </Button>
                          <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={() => setConfirmation({
                              user, path: "reject", destructive: true,
                              title: "Recusar cadastro",
                              description: `O pedido de ${fullName(user)} (${user.email}) será apagado.`,
                            })}
                          >
                            Recusar
                          </Button>
                        </>
                      )}

                      {user.status === "active" && !locked && (
                        <>
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setConfirmation({
                              user, path: "role", role: nextRole,
                              title: `Tornar ${nextRole}`,
                              description: nextRole === "Admin"
                                ? `${fullName(user)} poderá cadastrar itens, imprimir etiquetas e gerenciar usuários.`
                                : `${fullName(user)} perderá o acesso às funções de administrador.`,
                            })}
                          >
                            Tornar {nextRole}
                          </Button>
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setConfirmation({
                              user, path: "reset-password",
                              title: "Redefinir senha",
                              description: `Será gerada uma senha provisória para ${fullName(user)}, que terá de trocá-la no próximo acesso. As sessões abertas serão encerradas.`,
                            })}
                          >
                            Redefinir senha
                          </Button>
                          <Button
                            variant="destructive"
                            disabled={busy}
                            onClick={() => setConfirmation({
                              user, path: "deactivate", destructive: true,
                              title: "Desativar usuário",
                              description: `${fullName(user)} perderá o acesso. O histórico de movimentações é mantido e a conta pode ser reativada.`,
                            })}
                          >
                            Desativar
                          </Button>
                        </>
                      )}

                      {user.status === "disabled" && (
                        <Button variant="outline" disabled={busy} onClick={() => run({ user, path: "reactivate" })}>
                          Reativar
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* só fecha pelo botão: a senha não pode ser vista de novo */}
      <Dialog open={temporary !== null}>
        {temporary && (
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Senha provisória</DialogTitle>
              <DialogDescription>
                Envie esta senha para {fullName(temporary.user)}. Ela não será mostrada novamente.
              </DialogDescription>
            </DialogHeader>
            <p className="select-all rounded-lg bg-muted px-4 py-3 text-center font-mono text-lg">
              {temporary.password}
            </p>
            <DialogFooter>
              <Button onClick={() => setTemporary(null)}>Já anotei</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={confirmation !== null} onOpenChange={(open) => !open && setConfirmation(null)}>
        {confirmation && (
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{confirmation.title}</DialogTitle>
              <DialogDescription>{confirmation.description}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmation(null)}>
                Cancelar
              </Button>
              <Button
                variant={confirmation.destructive ? "destructive" : "default"}
                onClick={() => run(confirmation)}
              >
                Confirmar
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
