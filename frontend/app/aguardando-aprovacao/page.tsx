import { GeistSans } from "geist/font/sans"
import { Clock } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"

export default function AguardandoAprovacao() {
  return (
    <main className={`${GeistSans.className} antialiased flex min-h-screen flex-col
      items-center justify-center gap-4 bg-black/95 px-6 text-center text-white`}>
      <Image src="/fei-baja.png" width={100} height={100} alt="Logo FEI Baja" loading="eager" />

      <Clock className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-2xl font-bold">Aguardando aprovação</h1>
      <p className="max-w-sm text-pretty text-sm text-muted-foreground">
        Seu cadastro foi recebido. Um administrador precisa aprová-lo antes do primeiro acesso. Depois disso, é só
        entrar com o e-mail ou usuário e a senha que você escolheu.
      </p>

      <Link href="/login" className={buttonVariants({ className: "h-9 px-6" })}>
        Voltar ao login
      </Link>
    </main>
  )
}
