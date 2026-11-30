"use client";
import { PageHeader } from "@/shared/components/page-header";
import { CategoriesPanel } from "@/features/catalog/components/categories-panel";

/* /categorias continua abrindo (favoritos antigos), com o mesmo painel que Produtos abre (spec 051). */
export default function Categories() {
  return (
    <>
      <PageHeader title="Categorias" description="Categorias de produto. Também em Produtos → Gerenciar categorias." />
      <CategoriesPanel />
    </>
  );
}
