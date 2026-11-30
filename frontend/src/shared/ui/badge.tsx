import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/lib/utils";

/* Selo de situação (spec 052): sempre texto e ícone, nunca só cor. Cores dos tokens --badge-*, medidas nos dois
   temas contra o fundo do próprio selo (4,5:1 ou mais). */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm font-medium whitespace-nowrap font-[family-name:var(--font-display)] [&>svg]:shrink-0",
  {
    variants: {
      tone: {
        success: "text-[var(--badge-success)] bg-[var(--badge-success-bg)] border-[color-mix(in_srgb,var(--badge-success)_35%,transparent)]",
        warning: "text-[var(--badge-warning)] bg-[var(--badge-warning-bg)] border-[color-mix(in_srgb,var(--badge-warning)_35%,transparent)]",
        danger: "text-[var(--badge-danger)] bg-[var(--badge-danger-bg)] border-[color-mix(in_srgb,var(--badge-danger)_35%,transparent)]",
        info: "text-[var(--badge-info)] bg-[var(--badge-info-bg)] border-[color-mix(in_srgb,var(--badge-info)_35%,transparent)]",
        neutral: "text-[var(--badge-neutral)] bg-[var(--badge-neutral-bg)] border-[color-mix(in_srgb,var(--badge-neutral)_35%,transparent)]",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({ className, tone, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
