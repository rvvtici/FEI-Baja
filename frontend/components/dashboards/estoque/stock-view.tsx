"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Archive, ArrowRightLeft, MoreVertical, Pencil, RotateCcw, Search, Trash2 } from "lucide-react"
import { useCurrentUser } from "@/components/auth-guard"
import { ItemMovimentForm } from "@/components/dashboards/principal/item-movimentation-card"
import type { Item } from "@/components/types/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { apiErrorMessage, apiFetch } from "@/lib/api"
import { cn } from "@/lib/utils"
import { EditItemDialog, SELECT_CLASS, TYPE_LABELS, type Category } from "./edit-item-dialog"

const PAGE_SIZE = 20

type Confirmation = { kind: "deactivate" | "delete"; item: Item }
type Feedback = { kind: "ok" | "error"; text: string }

const STATUS_VARIANT = { Comprar: "destructive", "Atenção": "outline", OK: "secondary" } as const

export function StockView() {
  const { can_register_items: isAdmin } = useCurrentUser()

  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("")
  const [typeFilter, setTypeFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [activeFilter, setActiveFilter] = useState<"active" | "inactive" | "all">("active")
  const [page, setPage] = useState(1)

  const [moving, setMoving] = useState<Item | null>(null)
  const [editing, setEditing] = useState<Item | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [respItems, respCategories] = await Promise.all([apiFetch("/api/itens/"), apiFetch("/api/categorias/")])
      if (!respItems.ok || !respCategories.ok) throw new Error()
      setItems(await respItems.json())
      setCategories(await respCategories.json())
      setLoadError(null)
    } catch {
      setLoadError("Não foi possível carregar o estoque.")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const loadOnOpen = async () => {
      await load()
    }
    loadOnOpen()
  }, [load])

  // qualquer mudança de filtro volta para a primeira página
  const filter = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return items.filter((i) => {
      if (activeFilter === "active" && i.is_active === false) return false
      if (activeFilter === "inactive" && i.is_active !== false) return false
      if (categoryFilter && String(i.category) !== categoryFilter) return false
      if (typeFilter && (i.item_type ?? "") !== typeFilter) return false
      if (statusFilter && i.status !== statusFilter) return false
      if (!term) return true
      return [i.code, i.name, i.brand, i.dimensions, i.category_name].some((v) => v?.toLowerCase().includes(term))
    })
  }, [items, search, categoryFilter, typeFilter, statusFilter, activeFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  const changeItem = async (request: () => Promise<Response>, success: string, failure: string) => {
    setConfirmation(null)
    setFeedback(null)
    setBusy(true)
    try {
      const resp = await request()
      if (resp.ok) setFeedback({ kind: "ok", text: success })
      else setFeedback({ kind: "error", text: resp.status === 403 ? "Você não tem permissão para isso." : await apiErrorMessage(resp, failure) })
      // recarrega também no erro: outra pessoa pode ter mudado o item
      await load()
    } catch {
      setFeedback({ kind: "error", text: "Erro de rede. Tente novamente." })
    } finally {
      setBusy(false)
    }
  }

  const setActive = (item: Item, active: boolean) =>
    changeItem(
      () => apiFetch(`/api/itens/${item.id}/`, { method: "PATCH", body: JSON.stringify({ is_active: active }) }),
      active ? `${item.name} foi reativado.` : `${item.name} foi inativado.`,
      "Não foi possível alterar o item.",
    )

  const remove = (item: Item) =>
    changeItem(
      () => apiFetch(`/api/itens/${item.id}/`, { method: "DELETE" }),
      `${item.name} foi excluído.`,
      "Não foi possível excluir o item.",
    )

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <Card className="px-6 py-10 text-center">
        <p className="text-sm text-red-500">{loadError}</p>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Estoque</h1>
        <p className="text-sm text-muted-foreground">
          {filtered.length} de {items.length} itens
        </p>
      </div>

      {feedback && (
        <p
          role="status"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm font-medium",
            feedback.kind === "error"
              ? "border-red-500/30 bg-red-500/10 text-red-500"
              : "border-green-500/30 bg-green-500/10 text-green-600",
          )}
        >
          {feedback.text}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => filter(setSearch)(e.target.value)}
            placeholder="Buscar por código, nome, marca ou dimensões"
            aria-label="Buscar item"
            className="pl-8"
          />
        </div>
        <select aria-label="Categoria" value={categoryFilter} onChange={(e) => filter(setCategoryFilter)(e.target.value)} className={cn(SELECT_CLASS, "w-auto")}>
          <option value="">Todas as categorias</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select aria-label="Tipo" value={typeFilter} onChange={(e) => filter(setTypeFilter)(e.target.value)} className={cn(SELECT_CLASS, "w-auto")}>
          <option value="">Todos os tipos</option>
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select aria-label="Situação do estoque" value={statusFilter} onChange={(e) => filter(setStatusFilter)(e.target.value)} className={cn(SELECT_CLASS, "w-auto")}>
          <option value="">Todo o estoque</option>
          <option value="Comprar">Comprar</option>
          <option value="Atenção">Atenção</option>
          <option value="OK">OK</option>
        </select>
        <select
          aria-label="Ativos e inativos"
          value={activeFilter}
          onChange={(e) => filter(setActiveFilter)(e.target.value as typeof activeFilter)}
          className={cn(SELECT_CLASS, "w-auto")}
        >
          <option value="active">Só ativos</option>
          <option value="inactive">Só inativos</option>
          <option value="all">Ativos e inativos</option>
        </select>
      </div>

      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-semibold">Código</th>
                <th className="px-3 py-2 font-semibold">Item</th>
                <th className="px-3 py-2 font-semibold">Tipo</th>
                <th className="px-3 py-2 font-semibold">Categoria</th>
                <th className="px-3 py-2 font-semibold">Estoque</th>
                <th className="py-2 pl-3"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">Nenhum item encontrado.</td>
                </tr>
              )}
              {visible.map((item) => {
                const inactive = item.is_active === false
                const detail = item.brand || item.dimensions || item.expiration
                return (
                  <tr key={item.id} className={cn(inactive && "text-muted-foreground")}>
                    <td className="py-3 pr-3 font-mono text-xs">{item.code}</td>
                    <td className="px-3 py-3">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {item.name}
                        {inactive && <Badge variant="outline">Inativo</Badge>}
                      </p>
                      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
                    </td>
                    <td className="px-3 py-3">
                      {item.item_type ? TYPE_LABELS[item.item_type] : <Badge variant="outline">Sem tipo</Badge>}
                    </td>
                    <td className="px-3 py-3">{item.category_name || "Geral"}</td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="font-semibold tabular-nums">{item.qty}</span>
                        <span className="text-xs text-muted-foreground">mín. {item.minimum_qty}</span>
                        <Badge variant={STATUS_VARIANT[item.status as keyof typeof STATUS_VARIANT] ?? "secondary"}>{item.status}</Badge>
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Ações de ${item.name}`} disabled={busy} />}>
                          <MoreVertical />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem disabled={inactive} onClick={() => setMoving(item)}>
                            <ArrowRightLeft className="text-sky-500" /> Movimentar
                          </DropdownMenuItem>
                          {isAdmin && (
                            <>
                              <DropdownMenuItem onClick={() => setEditing(item)}>
                                <Pencil className="text-amber-500" /> Editar
                              </DropdownMenuItem>
                              {inactive ? (
                                <DropdownMenuItem onClick={() => setActive(item, true)}>
                                  <RotateCcw className="text-green-600" /> Reativar
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onClick={() => setConfirmation({ kind: "deactivate", item })}>
                                  <Archive className="text-orange-500" /> Inativar
                                </DropdownMenuItem>
                              )}
                              {/* só quem nunca foi movimentado pode ser excluído */}
                              {item.movement_count === 0 && (
                                <DropdownMenuItem variant="destructive" onClick={() => setConfirmation({ kind: "delete", item })}>
                                  <Trash2 /> Excluir
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} de {filtered.length}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" disabled={current === 1} onClick={() => setPage(current - 1)}>Anterior</Button>
            <span>Página {current} de {pageCount}</span>
            <Button variant="outline" disabled={current === pageCount} onClick={() => setPage(current + 1)}>Próxima</Button>
          </div>
        </div>
      )}

      <Dialog open={moving !== null} onOpenChange={(open) => !open && setMoving(null)}>
        {moving && (
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Movimentar item</DialogTitle>
            </DialogHeader>
            <ItemMovimentForm
              scannedItem={moving}
              onSuccessSave={() => {
                setMoving(null)
                setFeedback({ kind: "ok", text: "Movimentação registrada." })
                load()
              }}
            />
          </DialogContent>
        )}
      </Dialog>

      <EditItemDialog
        item={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          setFeedback({ kind: "ok", text: "Item atualizado." })
          load()
        }}
      />

      <Dialog open={confirmation !== null} onOpenChange={(open) => !open && setConfirmation(null)}>
        {confirmation && (
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{confirmation.kind === "delete" ? "Excluir item" : "Inativar item"}</DialogTitle>
              <DialogDescription>
                {confirmation.kind === "delete"
                  ? `${confirmation.item.name} (${confirmation.item.code}) será apagado de vez. Isso não pode ser desfeito.`
                  : `${confirmation.item.name} deixa de aparecer nas listas e não aceita novas movimentações. O histórico é mantido e dá para reativar depois.`}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmation(null)}>Cancelar</Button>
              <Button
                variant={confirmation.kind === "delete" ? "destructive" : "default"}
                onClick={() => (confirmation.kind === "delete" ? remove(confirmation.item) : setActive(confirmation.item, false))}
              >
                {confirmation.kind === "delete" ? "Excluir" : "Inativar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
