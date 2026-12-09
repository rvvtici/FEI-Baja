"use client"

import { useMemo, useState } from "react"
import { Menu, QrCode } from "lucide-react"
import { AppSidebar } from "@/components/app-sidebar"
import { DashboardView } from "@/components/dashboards/principal/dashboard-view"
import { CompeticaoView } from "@/components/dashboards/competicao/competicao-view"
import { OrcamentosView } from "@/components/dashboards/orcamentos/orcamentos-view"
import { FerramentasView } from "@/components/dashboards/ferramentas/ferramentas-view"
import { LogsView } from "@/components/dashboards/logs/logs-view"
import { LabelsView } from "@/components/dashboards/etiquetas/labels-view"
import { UsersView } from "@/components/dashboards/usuarios/users-view"
import { StockView } from "@/components/dashboards/estoque/stock-view"
import { PlaceholderView } from "@/components/dashboards/placeholder-view"
import { Button } from "@/components/ui/button"
import { canAccess, navItems, type TabId } from "@/lib/navigation"
import { logoutUser } from "@/utils/auth"
import { useRouter } from "next/navigation"
import { AuthGuard, useCurrentUser } from "@/components/auth-guard"
import { NoPermission } from "@/components/no-permission"

type SelectId = TabId

export default function Page() {
  return (
    <AuthGuard>
      <DashboardPage />
    </AuthGuard>
  )
}

function DashboardPage() {
  const user = useCurrentUser()
  const [active, setActive] = useState<SelectId>("dashboard")
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  const current = useMemo(() => navItems.find((n) => n.id === active)!, [active])
  const router = useRouter()

  const handleLogout = async () => {
    setLogoutError(null)
    try {
      await logoutUser()
      router.replace("/login")
    } catch (e) {
      console.error("Não foi possível sair:", e)
      setLogoutError("Erro ao fazer logout. Tente novamente.")
    }
  }

  
  //alem dos itens principais tb pega as categorias
  // const current = navItems
  // .flatMap((item) => [
  //   item,
  //   ...(item.categorias ?? []),
  // ])
  // .find((item) => item.id === active)

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar
        active={active}
        onSelect={(id) => {
          setActive(id)
          setSidebarOpen(false)
        }}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background/80 px-4 py-3 backdrop-blur md:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            {logoutError && <p role="alert" className="text-sm font-medium text-red-500">{logoutError}</p>}
            {/* <h1 className="truncate text-lg font-semibold leading-tight">{current.label}</h1>
            <p className="truncate text-sm text-muted-foreground">{current.descricao}</p> */}
          </div>
            <a href="/">
              <Button variant="outline" className="gap-2">
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">Escanear</span>
              </Button>
            </a>
            <div>
              <Button onClick={handleLogout}>
                Sair
              </Button>
            </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-4 md:p-8">
          {!canAccess(current, user) ? (
            <NoPermission title={current.label} />
          ) : active === "dashboard" ? (
            <DashboardView />
          ) : active === "competicao" ? (
            <CompeticaoView />
          ) : active === "orcamentos" ? (
            <OrcamentosView />
          ) : active === "etiquetas" ? (
            <LabelsView />
          ) : active === "estoque-geral" ? (
            <StockView />
          ) : active === "usuarios" ? (
            <UsersView />
          ) : active === "logs" ? (
            <LogsView />
          ): active === "ferramentas" ? (
            <FerramentasView />
          ):(
            <PlaceholderView icon={current.icon} title={current.label} description={current.descricao} />
            // <PlaceholderView icon={Menu} title={"teste"} description={"teste"} />
          )}
        </main>
        
      </div>
    </div>
  )
}
