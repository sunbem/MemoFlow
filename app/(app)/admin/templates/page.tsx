import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { TemplateManager } from "./template-manager";

export const metadata: Metadata = { title: "Workflow templates" };

export default async function TemplatesPage() {
  const user = await requireOrgAdmin();

  const templates = await prisma.workflowTemplate.findMany({
    where: { organizationId: user.organizationId },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { steps: { orderBy: { position: "asc" } } },
  });

  return (
    <>
      <PageHeader
        title="Workflow templates"
        description="Reusable approval chains. A template defines the ordered positions; the author assigns a real person to each one when submitting a memo."
      />
      <TemplateManager
        templates={templates.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
          isActive: t.isActive,
          steps: t.steps.map((s) => ({ label: s.label, stepType: s.stepType })),
        }))}
      />
    </>
  );
}
