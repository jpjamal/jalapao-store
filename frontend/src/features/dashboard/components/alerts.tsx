import Link from "next/link";
import { type AuthorizationAlert, type Certificate } from "@/features/dashboard/types";

/* A autorização de uma loja de marketplace vence calada: o token renova normalmente até o
   dia em que não renova mais, e a sincronia simplesmente para. Aviso antes, no painel. */
export function AvisoAutorizacao({ avisos }: { avisos: AuthorizationAlert[] }) {
  if (!avisos.length) return null;
  return (
    <div
      role="alert"
      className="border border-destructive text-destructive rounded-md p-4 mb-6"
    >
      <b>Autorização de marketplace perto de vencer.</b>
      <ul className="list-disc pl-5 mt-2 space-y-1">
        {avisos.map((a) => (
          <li key={`${a.channel}-${a.name}`}>
            {a.channel_label} · {a.name} —{" "}
            {a.days_left < 0
              ? "já venceu"
              : `${a.days_left} dia${a.days_left === 1 ? "" : "s"}`}
            , até{" "}
            {new Date(a.expires_at).toLocaleDateString("pt-BR")}
          </li>
        ))}
      </ul>
      <p className="mt-2">
        Quando vencer, a sincronia para sem avisar.{" "}
        <Link href="/integracoes" className="underline font-semibold">
          Autorizar de novo
        </Link>
        .
      </p>
    </div>
  );
}

/* O certificado é de IP, com perfil shortlived: dura ~6 dias e o certbot tenta
   renovar a cada 12h. Se a renovação falhar em silêncio o site cai — então o
   painel passa a mostrar os dias restantes, e grita quando encurtam demais. */
export function AvisoCertificado({ cert }: { cert: Certificate }) {
  if (!cert) return null;
  const dias = cert.days_left;
  const quando = new Date(cert.expires_at).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
  if (!cert.alert)
    return (
      <p className="text-sm text-muted-foreground mt-6">
        Certificado HTTPS válido por mais {dias} dia{dias === 1 ? "" : "s"}, até{" "}
        {quando}. A renovação é automática.
      </p>
    );
  return (
    <div
      role="alert"
      className="border border-destructive text-destructive rounded-md p-4 mb-6"
    >
      <b>
        {dias < 0
          ? "O certificado HTTPS venceu."
          : `O certificado HTTPS vence em ${dias} dia${dias === 1 ? "" : "s"} (${quando}).`}
      </b>{" "}
      A renovação automática devia ter acontecido antes disso — provavelmente
      falhou. Confira o certbot na VPS com{" "}
      <code>docker compose … logs --tail 100 certbot</code> antes que o site saia
      do ar.
    </div>
  );
}
