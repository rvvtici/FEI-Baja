import { Clock } from "lucide-react"
import Link from "next/link"
import { AuthShell } from "@/components/auth-shell"
import { buttonVariants } from "@/components/ui/button"

export default function AguardandoAprovacao() {
  return (
    <AuthShell className="gap-4 text-center">
      <Clock className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-2xl font-bold">Aguardando aprovação</h1>
      <p className="max-w-sm text-pretty text-sm text-muted-foreground">
        Seu cadastro foi recebido. Um administrador precisa aprová-lo antes do primeiro acesso. Depois disso, é só
        entrar com o e-mail ou usuário e a senha que você escolheu.
      </p>

      <Link href="/login" className={buttonVariants({ className: "h-9 px-6" })}>
        Voltar ao login
      </Link>
    </AuthShell>
  )
}
