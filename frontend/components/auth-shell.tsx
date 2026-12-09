import { GeistSans } from "geist/font/sans"
import Image from "next/image"
import { cn } from "@/lib/utils"

// Moldura das telas fora do painel (login, cadastro etc.): mesmo fundo e mesma largura em todas
export function AuthShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <main className={`${GeistSans.className} dark flex min-h-screen flex-col items-center
      justify-center bg-background px-6 py-8 text-foreground antialiased`}>
      {/* o PNG tem fundo preto: lighten faz o preto assumir a cor da página */}
      <Image src="/fei-baja.png" width={100} height={100} className="block p-[1px] mix-blend-lighten" alt="Logo FEI Baja" loading="eager" />
      <div className={cn("flex w-72 max-w-full flex-col items-center gap-2", className)}>{children}</div>
    </main>
  )
}
