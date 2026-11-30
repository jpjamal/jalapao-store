import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, IBM_Plex_Mono, Source_Serif_4 } from "next/font/google";
import { BASE } from "@/shared/api/client";
import { ServiceWorker } from "@/shared/pwa/service-worker";
import "./globals.css";

/* Fontes da marca servidas pelo próprio app (spec 052): o next/font baixa no build, então são as mesmas no
   Android, iPhone, Windows e Mac e nenhuma requisição de fonte sai para fora do domínio. */
const display = Barlow_Semi_Condensed({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-barlow",
});
const body = Source_Serif_4({ subsets: ["latin"], weight: ["400"], display: "swap", variable: "--font-source-serif" });
const data = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], display: "swap", variable: "--font-plex-mono" });

export const metadata: Metadata = {
  title: "Jalapão Store | Gestão",
  description: "Produtos, estoque e resultados da Jalapão Store",
  applicationName: "Jalapão Store",
  // arquivos de public/ levam o basePath à mão (ver app/manifest.ts); ícones: `npm run icons`
  icons: {
    icon: [{ url: `${BASE}/icons/favicon-48.png`, sizes: "48x48", type: "image/png" }],
    apple: [{ url: `${BASE}/icons/apple-touch-icon.png`, sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Jalapão Store", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

// cor da barra do sistema no app instalado, acompanhando o tema claro ou escuro
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f2ea" },
    { media: "(prefers-color-scheme: dark)", color: "#17100a" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={`${display.variable} ${body.variable} ${data.variable}`}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
