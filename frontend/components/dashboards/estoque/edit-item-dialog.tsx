"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Item } from "@/components/types/types"
import { apiFetch } from "@/lib/api"

export type Category = { id: number; name: string }

export const TYPE_LABELS: Record<string, string> = {
  MATERIAL: "Material",
  TOOL: "Ferramenta",
  CONSUMABLE: "Consumível",
}

export const SELECT_CLASS = "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm"

type Errors = Record<string, string>

type Props = {
  item: Item | null
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}

export function EditItemDialog({ item, categories, onClose, onSaved }: Props) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      {/* a key refaz o formulário a cada item aberto */}
      {item && <EditForm key={item.id} item={item} categories={categories} onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  )
}

function EditForm({ item, categories, onClose, onSaved }: Props & { item: Item }) {
  const [name, setName] = useState(item.name)
  const [itemType, setItemType] = useState<string>(item.item_type ?? "")
  const [category, setCategory] = useState(String(item.category))
  const [minimumQty, setMinimumQty] = useState(String(item.minimum_qty))
  const [brand, setBrand] = useState(item.brand ?? "")
  const [expiration, setExpiration] = useState(item.expiration ?? "")
  const [dimensions, setDimensions] = useState(item.dimensions ?? "")
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  // campo de cada tipo, para avisar o que se perde ao trocar o tipo
  const typeField: Record<string, [string, string | undefined]> = {
    MATERIAL: ["Dimensões", item.dimensions],
    TOOL: ["Marca", item.brand],
    CONSUMABLE: ["Vencimento", item.expiration],
  }
  const warnings: string[] = []
  if (category !== String(item.category) && (item.movement_count ?? 0) > 0) {
    const newName = categories.find((c) => String(c.id) === category)?.name ?? "a nova categoria"
    warnings.push(`O código continua ${item.code}, e as movimentações antigas passam a aparecer em ${newName}.`)
  }
  const [lostLabel, lostValue] = typeField[item.item_type ?? ""] ?? []
  if (item.item_type && itemType !== item.item_type && lostValue) {
    warnings.push(`Ao trocar o tipo, a informação do tipo anterior será apagada (${lostLabel}: ${lostValue}).`)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrors({})
    setSaving(true)
    try {
      const resp = await apiFetch(`/api/itens/${item.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          name,
          item_type: itemType,
          category: Number(category),
          minimum_qty: Number(minimumQty),
          // só vai o campo do tipo escolhido
          brand: itemType === "TOOL" ? brand : null,
          expiration: itemType === "CONSUMABLE" ? expiration || null : null,
          dimensions: itemType === "MATERIAL" ? dimensions : null,
        }),
      })
      if (resp.ok) {
        onSaved()
        return
      }
      if (resp.status === 403) {
        setErrors({ general: "Você não tem permissão para editar itens." })
        return
      }
      const data = await resp.json().catch(() => null)
      const fieldErrors: Errors = {}
      for (const [field, messages] of Object.entries(data ?? {})) {
        if (Array.isArray(messages) && typeof messages[0] === "string") fieldErrors[field] = messages.join(" ")
      }
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { general: "Não foi possível salvar o item." })
    } catch {
      setErrors({ general: "Erro de rede. Tente novamente." })
    } finally {
      setSaving(false)
    }
  }

  const field = (id: string, label: string, control: React.ReactNode) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {control}
      {errors[id] && <p className="text-xs text-red-500">{errors[id]}</p>}
    </div>
  )

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Editar item</DialogTitle>
        <DialogDescription>
          Código <span className="font-mono">{item.code}</span> (não muda) · estoque atual {item.qty} (só muda por
          movimentação)
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={submit} className="flex flex-col gap-3">
        {field("name", "Nome", <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />)}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field(
          "item_type",
          "Tipo",
          <select id="item_type" required value={itemType} onChange={(e) => setItemType(e.target.value)} className={SELECT_CLASS}>
            {!itemType && <option value="">Selecione o tipo...</option>}
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>,
        )}

        {itemType === "MATERIAL" &&
          field("dimensions", "Dimensões", <Input id="dimensions" value={dimensions} onChange={(e) => setDimensions(e.target.value)} />)}
        {itemType === "TOOL" &&
          field("brand", "Fabricante / Marca", <Input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} />)}
        {itemType === "CONSUMABLE" &&
          field("expiration", "Vencimento", <Input id="expiration" type="date" value={expiration} onChange={(e) => setExpiration(e.target.value)} />)}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

        {field(
          "category",
          "Categoria",
          <select id="category" required value={category} onChange={(e) => setCategory(e.target.value)} className={SELECT_CLASS}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>,
        )}

        {field(
          "minimum_qty",
          "Estoque mínimo",
          <Input id="minimum_qty" type="number" min={0} required value={minimumQty} onChange={(e) => setMinimumQty(e.target.value)} />,
        )}
        </div>

        {warnings.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
            {warnings.map((w) => <p key={w}>{w}</p>)}
          </div>
        )}

        {errors.general && <p role="alert" className="text-sm font-medium text-red-500">{errors.general}</p>}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
