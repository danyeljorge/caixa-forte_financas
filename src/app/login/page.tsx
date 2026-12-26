"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Lock, Mail, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { GoogleAuthButton } from "@/components/google-auth-button";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (res?.error) {
        setError("E-mail ou senha inválidos.");
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Erro ao conectar. Tente novamente.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F5] px-4 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 rounded-2xl overflow-hidden bg-[#141010] shadow-md">
            <Image
              src="/icons/icon-192x192.png"
              alt="Caixa Forte"
              width={56}
              height={56}
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="mt-4 font-headline text-2xl font-bold tracking-tight text-[#1B1C1A]">
            CAIXA FORTE
          </h1>
          <p className="text-xs font-semibold text-[#AC3400]">Gestão Financeira</p>
          <p className="mt-2 text-xs text-[#4E4543]">
            Acesso privado ao seu painel financeiro pessoal
          </p>
        </div>

        <Card className="shadow-sm">
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail de acesso</Label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#7F7572]" />
                  <Input
                    id="email"
                    type="email"
                    required
                    placeholder="admin@caixaforte.app"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#7F7572]" />
                  <Input
                    id="password"
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10"
                    autoComplete="current-password"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-3 py-2 text-xs font-medium text-[#93000A]">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Entrando...
                  </>
                ) : (
                  "Entrar no Caixa Forte"
                )}
              </Button>
            </form>

            <div className="mt-4">
              <GoogleAuthButton label="Entrar com Google" />
            </div>

            <div className="mt-5 border-t border-[#D1C4C1]/50 pt-4 text-center text-xs text-[#4E4543]">
              Primeiro acesso?{" "}
              <Link
                href="/cadastro"
                className="font-semibold text-[#0E7C5B] hover:underline"
              >
                Criar cadastro
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
