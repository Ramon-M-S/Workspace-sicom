import { randomUUID } from "node:crypto";
import type { PapelMembroProjetoTcc, StatusSecaoTcc } from "../generated/prisma/enums";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../prisma";
import { assertProjectPermission } from "./authorization";
import { TccApiError } from "./errors";
import { toPrismaJsonObject } from "./prisma-json";
import { evaluateSubmissionReadiness } from "./submission-rules";
import { projectTransitionInputSchema } from "./api-schemas";

type TccDbClient = Prisma.TransactionClient | typeof prisma;

const WORKFLOW_ORIGINS = [
  "MARCO_SUBMISSAO_REVISAO",
  "MARCO_DEVOLUCAO_AJUSTES",
  "MARCO_APROVACAO",
] as const;

export type TccProjectWorkflowState =
  | "RASCUNHO"
  | "EM_REVISAO"
  | "DEVOLVIDO_PARA_AJUSTES"
  | "APROVADO";

const STATE_BY_ORIGIN: Record<
  (typeof WORKFLOW_ORIGINS)[number],
  TccProjectWorkflowState
> = {
  MARCO_SUBMISSAO_REVISAO: "EM_REVISAO",
  MARCO_DEVOLUCAO_AJUSTES: "DEVOLVIDO_PARA_AJUSTES",
  MARCO_APROVACAO: "APROVADO",
};

async function loadWorkflowProject(
  client: TccDbClient,
  projectId: string,
) {
  const project = await client.projetoTcc.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      snapshotModeloJson: true,
      titulo: true,
      subtitulo: true,
      instituicao: true,
      programa: true,
      cidade: true,
      anoConclusao: true,
      autores: {
        select: { nome: true, email: true },
        orderBy: { ordem: "asc" },
      },
    },
  });
  if (!project) throw new TccApiError(404, "Projeto não encontrado.");

  const sections = await client.secaoTcc.findMany({
    where: { projetoId: projectId },
    orderBy: [{ secaoPaiId: "asc" }, { ordem: "asc" }, { id: "asc" }],
    include: {
      comentarios: {
        select: { id: true, conteudo: true, resolvido: true },
        orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      },
    },
  });
  const files = await client.arquivoTcc.findMany({
    where: { projetoId: projectId },
    select: { id: true },
  });
  return {
    project,
    sections,
    validFileIds: new Set(files.map((file) => file.id)),
  };
}

function evaluateProjectReadiness(
  project: Awaited<ReturnType<typeof loadWorkflowProject>>["project"],
  sections: Awaited<ReturnType<typeof loadWorkflowProject>>["sections"],
  validFileIds: ReadonlySet<string>,
) {
  return evaluateSubmissionReadiness({
    snapshot: project.snapshotModeloJson,
    project: {
      titulo: project.titulo,
      subtitulo: project.subtitulo,
      instituicao: project.instituicao,
      programa: project.programa,
      cidade: project.cidade,
      anoConclusao: project.anoConclusao,
    },
    authors: project.autores,
    sections,
    validFileIds,
  });
}

export async function getWorkflowState(
  client: TccDbClient,
  sectionIds: string[],
): Promise<TccProjectWorkflowState> {
  if (sectionIds.length === 0) return "RASCUNHO";
  const milestones = await client.versaoSecaoTcc.findMany({
    where: {
      secaoId: { in: sectionIds },
      origem: { in: [...WORKFLOW_ORIGINS] },
    },
    orderBy: [{ secaoId: "asc" }, { numeroVersao: "desc" }],
    select: { secaoId: true, numeroVersao: true, origem: true, resumo: true },
  });
  const latestBySection = new Map<
    string,
    (typeof milestones)[number]
  >();
  for (const milestone of milestones) {
    if (!latestBySection.has(milestone.secaoId)) {
      latestBySection.set(milestone.secaoId, milestone);
    }
  }
  const referenceMilestone = latestBySection.get(sectionIds[0]);
  if (
    sectionIds.some((sectionId) => {
      const milestone = latestBySection.get(sectionId);
      return (
        milestone?.origem !== referenceMilestone?.origem ||
        milestone?.resumo !== referenceMilestone?.resumo
      );
    })
  ) {
    throw new TccApiError(
      409,
      "Os marcos de fluxo divergem entre as seções do projeto.",
    );
  }
  if (!referenceMilestone) return "RASCUNHO";
  const origin = WORKFLOW_ORIGINS.find(
    (candidate) => candidate === referenceMilestone.origem,
  );
  if (!origin) {
    throw new TccApiError(409, "O último marco do projeto é inválido.");
  }
  return STATE_BY_ORIGIN[origin];
}

export async function assertTccProjectSectionsEditable(
  client: TccDbClient,
  projectId: string,
): Promise<void> {
  const sections = await client.secaoTcc.findMany({
    where: { projetoId: projectId },
    orderBy: [{ secaoPaiId: "asc" }, { ordem: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  const state = await getWorkflowState(
    client,
    sections.map((section) => section.id),
  );
  if (state === "EM_REVISAO" || state === "APROVADO") {
    throw new TccApiError(
      409,
      "As seções não podem ser alteradas durante a revisão ou após a aprovação.",
    );
  }
}

export async function getTccProjectReadiness(
  userId: string,
  projectId: string,
) {
  return prisma.$transaction(async (tx) => {
    const membership = await tx.membroProjetoTcc.findFirst({
      where: { projetoId: projectId, usuarioId: userId, ativo: true },
      select: { papel: true, ativo: true },
    });
    assertProjectPermission(membership, "READ_PROJECT");
    const { project, sections, validFileIds } = await loadWorkflowProject(
      tx,
      projectId,
    );
    return {
      estado: await getWorkflowState(
        tx,
        sections.map((section) => section.id),
      ),
      ...evaluateProjectReadiness(project, sections, validFileIds),
    };
  });
}

function requireActionRole(
  papel: PapelMembroProjetoTcc,
  action: "SUBMETER_PARA_REVISAO" | "DEVOLVER_PARA_AJUSTES" | "APROVAR",
): void {
  if (action === "SUBMETER_PARA_REVISAO") {
    if (papel === "PROPRIETARIO" || papel === "COAUTOR_EDITOR") return;
    throw new TccApiError(403, "Somente autores do projeto podem submetê-lo.");
  }
  if (papel === "ORIENTADOR" || papel === "REVISOR") return;
  throw new TccApiError(
    403,
    "Somente orientadores ou revisores podem concluir esta transição.",
  );
}

function transitionConflict(message: string): never {
  throw new TccApiError(409, message);
}

export async function transitionTccProject(
  userId: string,
  projectId: string,
  input: unknown,
) {
  const data = projectTransitionInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const membership = await tx.membroProjetoTcc.findFirst({
      where: { projetoId: projectId, usuarioId: userId, ativo: true },
      select: { papel: true, ativo: true },
    });
    assertProjectPermission(membership, "READ_PROJECT");
    requireActionRole(membership.papel, data.acao);

    const { project, sections, validFileIds } = await loadWorkflowProject(
      tx,
      projectId,
    );
    if (sections.length === 0) {
      transitionConflict("O projeto não possui seções para transicionar.");
    }

    const currentState = await getWorkflowState(
      tx,
      sections.map((section) => section.id),
    );
    if (data.acao === "SUBMETER_PARA_REVISAO") {
      if (
        currentState !== "RASCUNHO" &&
        currentState !== "DEVOLVIDO_PARA_AJUSTES"
      ) {
        transitionConflict(
          `Não é possível submeter um projeto no estado ${currentState}.`,
        );
      }
      const readiness = evaluateProjectReadiness(
        project,
        sections,
        validFileIds,
      );
      if (!readiness.apto) {
        throw new TccApiError(
          409,
          "O projeto possui pendências de prontidão.",
          { readiness },
        );
      }
    } else if (currentState !== "EM_REVISAO") {
      transitionConflict(
        `Não é possível executar esta ação no estado ${currentState}.`,
      );
    }
    if (
      data.acao === "APROVAR" &&
      sections.some((section) =>
        section.comentarios.some((comment) => !comment.resolvido),
      )
    ) {
      transitionConflict(
        "Comentários pendentes devem ser resolvidos antes da aprovação.",
      );
    }

    const nextStatus: StatusSecaoTcc =
      data.acao === "SUBMETER_PARA_REVISAO"
        ? "EM_REVISAO"
        : data.acao === "APROVAR"
          ? "CONCLUIDA"
          : "EM_ANDAMENTO";
    for (const section of sections) {
      const update = await tx.secaoTcc.updateMany({
        where: {
          id: section.id,
          projetoId: projectId,
          revisaoAtual: section.revisaoAtual,
          status:
            data.acao === "SUBMETER_PARA_REVISAO"
              ? { not: "EM_REVISAO" }
              : "EM_REVISAO",
        },
        data: {
          status: nextStatus,
          revisaoAtual: { increment: 1 },
          ...(data.acao === "DEVOLVER_PARA_AJUSTES"
            ? { concluida: false }
            : {}),
          ...(data.acao === "APROVAR" ? { concluida: true } : {}),
        },
      });
      if (update.count !== 1) {
        transitionConflict(
          "O projeto foi alterado durante a transição; recarregue e tente novamente.",
        );
      }
    }

    const origem =
      data.acao === "SUBMETER_PARA_REVISAO"
        ? "MARCO_SUBMISSAO_REVISAO"
        : data.acao === "DEVOLVER_PARA_AJUSTES"
          ? "MARCO_DEVOLUCAO_AJUSTES"
          : "MARCO_APROVACAO";
    const eventId = randomUUID();
    const resumo =
      data.acao === "DEVOLVER_PARA_AJUSTES"
        ? `workflow:${eventId} | ${data.justificativa}`
        : data.acao === "APROVAR" && data.justificativa
          ? `workflow:${eventId} | ${data.justificativa}`
          : `workflow:${eventId}`;

    const snapshots = [];
    for (const section of sections) {
      const latestVersion = await tx.versaoSecaoTcc.findFirst({
        where: { secaoId: section.id },
        orderBy: { numeroVersao: "desc" },
        select: { numeroVersao: true },
      });
      const snapshot = await tx.versaoSecaoTcc.create({
        data: {
          secaoId: section.id,
          numeroVersao: (latestVersion?.numeroVersao ?? 0) + 1,
          revisaoBase: section.revisaoAtual,
          conteudoJson: toPrismaJsonObject(section.conteudoJson),
          origem,
          resumo,
          autorUsuarioId: userId,
        },
      });
      snapshots.push(snapshot);
    }

    return {
      estado: STATE_BY_ORIGIN[origem],
      snapshots,
    };
  });
}
