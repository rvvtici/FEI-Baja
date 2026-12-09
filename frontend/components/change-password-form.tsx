"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiFetch } from "@/lib/api"

const FIELDS = [
  { name: "current_password", label: "Senha atual", autoComplete: "current-password" },
  { name: "new_password", label: "Nova senha", autoComplete: "new-password" },
  { name: "confirmation", label: "Repita a nova senha", autoComplete: "new-password" },
] as const

type Field = (typeof FIELDS)[number]["name"]
type Errors = Partial<Record<Field | "general", string>>

const EMPTY: Record<Field, string> = { current_password: "", new_password: "", confirmation: "" }

export function ChangePasswordForm({ onSuccess }: { onSuccess: () => void }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (values.new_password !== values.confirmation) {
      setErrors({ confirmation: "As senhas não são iguais." })
      return
    }
    setErrors({})
    setSaving(true)
    try {
      const resp = await apiFetch("/api/users/change-password/", {
        method: "POST",
        body: JSON.stringify({ current_password: values.current_password, new_password: values.new_password }),
      })
      if (resp.ok) {
        setValues(EMPTY)
        onSuccess()
        return
      }
      const data = await resp.json().catch(() => ({}))
      const next: Errors = {
        current_password: data.current_password?.join(" "),
        new_password: data.new_password?.join(" "),
      }
      if (!next.current_password && !next.new_password) next.general = "Não foi possível alterar a senha."
      setErrors(next)
    } catch {
      setErrors({ general: "Erro de rede. Tente novamente." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3 text-left">
      {FIELDS.map((field) => (
        <div key={field.name} className="flex flex-col gap-1">
          <Label htmlFor={field.name}>{field.label}</Label>
          <Input
            id={field.name}
            className="h-9"
            type="password"
            required
            autoComplete={field.autoComplete}
            value={values[field.name]}
            onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
          />
          {errors[field.name] && <p className="text-xs text-red-500">{errors[field.name]}</p>}
        </div>
      ))}
      {errors.general && <p className="text-xs text-red-500">{errors.general}</p>}
      <Button type="submit" disabled={saving} className="h-9 w-full">
        {saving ? "Salvando..." : "Alterar senha"}
      </Button>
    </form>
  )
}
