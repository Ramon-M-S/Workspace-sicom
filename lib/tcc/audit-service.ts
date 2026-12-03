import type { z } from "zod";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../prisma";
import { assertTccProjectAccess } from "./project-access";
import { TccApiError } from "./errors";
import {
  tccActivityTypeSchema,
  tccProjectActivityQuerySchema,
} from "./api-schemas";

type ActivityType = z.infer<typeof tccActivityTypeSchema>;
type ActivityFilters = z.infer<typeof tccProjectActivityQuerySchema>;

type ActivitySection = { id: string; titulo: string };
type ActivityActor = { id: string; nome: string } | null;

export type TccProjectActivity = {
  id: string;
  type: ActivityType;
  occurredAt: string;
  actor: ActivityActor;
  summary: string;
  sections: ActivitySection[];
};

type ActivityEvent = TccProjectActivity & { actorId: string | null };
type TccDbClient = Prisma.TransactionClient | typeof prisma;

const ACTIVITY_WINDOW_LIMIT = 500;
const ACTIVITY_WINDOW_QUERY_TAKE = ACTIVITY_WINDOW_LIMIT + 1;

const WORKFLOW_LABELS: Record<string, string> = {
  MARCO_SUBMISSAO_REVISAO: "Projeto submetido para revisão",
  MARCO_DEVOLUCAO_AJUSTES: "Projeto devolvido para ajustes",
  MARCO_APROVACAO: "Projeto aprovado",
};

const WORKFLOW_ORIGINS = new Set(Object.keys(WORKFLOW_LABELS));
const WORKFLOW_ORIGIN_VALUES = Array.from(WORKFLOW_ORIGINS);
const VERSION_ACTIVITY_SELECT = {
  id: true,
  secaoId: true,
  numeroVersao: true,
  origem: true,
  resumo: true,
  criadoEm: true,
  secao: { select: { id: true, titulo: true } },
  autorUsuarioId: true,
  autorUsuario: { select: { id: true, nome: true } },
} satisfies Prisma.VersaoSecaoTccSelect;

type VersionActivityRecord = Prisma.VersaoSecaoTccGetPayload<{
  select: typeof VERSION_ACTIVITY_SELECT;
}>;

type WorkflowWindowGroup = {
  id: string;
  origin: string;
  occurredAt: Date;
  minId: string;
  recordCount: number;
  uuid?: string;
  legacyKey?: {
    resumo: string | null;
    origem: string;
    criadoEm: Date;
  };
};

function includesType(
  type: ActivityType | undefined,
  ...types: ActivityType[]
): boolean {
  return type === undefined || types.includes(type);
}

function isAfter(left: Date, right: Date): boolean {
  return left.getTime() > right.getTime();
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function workflowEventKey(version: {
  id: string;
  origem: string;
  resumo: string | null;
  criadoEm: Date;
}): string {
  const eventId = workflowEventUuid(version.resumo);
  return eventId
    ? `workflow:${eventId}`
    : `legacy:${version.origem}:${version.resumo ?? ""}:${version.criadoEm.toISOString()}`;
}

function workflowEventUuid(summary: string | null): string | null {
  return summary?.match(/workflow:([0-9a-f-]{36})/i)?.[1] ?? null;
}

async function loadWorkflowVersionWindow(
  client: TccDbClient,
  projectId: string,
  filters: ActivityFilters,
): Promise<{ records: VersionActivityRecord[]; truncated: boolean }> {
  const baseWhere: Prisma.VersaoSecaoTccWhereInput = {
    secao: { projetoId: projectId },
    origem: { in: WORKFLOW_ORIGIN_VALUES },
    ...(filters.authorId ? { autorUsuarioId: filters.authorId } : {}),
  };
  const candidates = await client.versaoSecaoTcc.findMany({
    where: {
      ...baseWhere,
      ...(filters.sectionId ? { secaoId: filters.sectionId } : {}),
    },
    orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
    take: ACTIVITY_WINDOW_QUERY_TAKE,
    select: { id: true, origem: true, resumo: true, criadoEm: true },
  });
  const boundedCandidates = candidates.slice(0, ACTIVITY_WINDOW_LIMIT);
  let truncated = candidates.length > ACTIVITY_WINDOW_LIMIT;

  const uuidCandidates = new Set<string>();
  const legacyCandidates = new Map<
    string,
    { resumo: string | null; origem: string; criadoEm: Date }
  >();
  for (const candidate of boundedCandidates) {
    const uuid = workflowEventUuid(candidate.resumo);
    if (uuid) {
      uuidCandidates.add(uuid);
    } else {
      const key = workflowEventKey(candidate);
      legacyCandidates.set(key, {
        resumo: candidate.resumo,
        origem: candidate.origem,
        criadoEm: candidate.criadoEm,
      });
    }
  }

  const uuidConditions = Array.from(uuidCandidates.keys(), (uuid) => ({
    resumo: { contains: uuid },
  }));
  const legacyConditions = Array.from(legacyCandidates.values(), (group) => ({
    resumo: group.resumo,
    origem: group.origem,
    criadoEm: group.criadoEm,
  }));
  const [uuidAggregates, legacyAggregates] = await Promise.all([
    uuidConditions.length > 0
      ? client.versaoSecaoTcc.groupBy({
          where: { ...baseWhere, OR: uuidConditions },
          by: ["resumo", "origem"],
          _count: { _all: true },
          _min: { criadoEm: true, id: true },
          orderBy: [
            { _min: { criadoEm: "desc" } },
            { resumo: "asc" },
            { origem: "asc" },
          ],
          take: ACTIVITY_WINDOW_QUERY_TAKE,
        })
      : Promise.resolve([]),
    legacyConditions.length > 0
      ? client.versaoSecaoTcc.groupBy({
          where: { ...baseWhere, OR: legacyConditions },
          by: ["resumo", "origem", "criadoEm"],
          _count: { _all: true },
          orderBy: [
            { criadoEm: "desc" },
            { resumo: "asc" },
            { origem: "asc" },
          ],
          take: ACTIVITY_WINDOW_QUERY_TAKE,
        })
      : Promise.resolve([]),
  ]);

  if (
    uuidAggregates.length > ACTIVITY_WINDOW_LIMIT ||
    legacyAggregates.length > ACTIVITY_WINDOW_LIMIT
  ) {
    truncated = true;
  }

  const workflowGroups = new Map<string, WorkflowWindowGroup>();
  if (uuidAggregates.length <= ACTIVITY_WINDOW_LIMIT) {
    for (const aggregate of uuidAggregates) {
      if (!aggregate.resumo || !aggregate._min?.criadoEm || !aggregate._min.id) {
        continue;
      }
      const uuid = workflowEventUuid(aggregate.resumo);
      if (!uuid) continue;
      const id = `workflow:${uuid}`;
      const current = workflowGroups.get(id);
      const recordCount = aggregate._count?._all ?? 0;
      if (!current) {
        workflowGroups.set(id, {
          id,
          uuid,
          origin: aggregate.origem,
          occurredAt: aggregate._min.criadoEm,
          minId: aggregate._min.id,
          recordCount,
        });
      } else {
        current.recordCount += recordCount;
        if (
          aggregate._min.criadoEm < current.occurredAt ||
          (aggregate._min.criadoEm.getTime() === current.occurredAt.getTime() &&
            compareIds(aggregate._min.id, current.minId) < 0)
        ) {
          current.occurredAt = aggregate._min.criadoEm;
          current.minId = aggregate._min.id;
          current.origin = aggregate.origem;
        }
      }
    }
  }

  if (legacyAggregates.length <= ACTIVITY_WINDOW_LIMIT) {
    for (const aggregate of legacyAggregates) {
      const key = workflowEventKey({
        id: "",
        origem: aggregate.origem,
        resumo: aggregate.resumo,
        criadoEm: aggregate.criadoEm,
      });
      workflowGroups.set(key, {
        id: key,
        origin: aggregate.origem,
        occurredAt: aggregate.criadoEm,
        minId: "",
        recordCount: aggregate._count?._all ?? 0,
        legacyKey: {
          resumo: aggregate.resumo,
          origem: aggregate.origem,
          criadoEm: aggregate.criadoEm,
        },
      });
    }
  }

  const orderedGroups = Array.from(workflowGroups.values()).sort(
    (left, right) =>
      right.occurredAt.getTime() - left.occurredAt.getTime() ||
      compareIds(left.id, right.id),
  );
  const selectedGroups: WorkflowWindowGroup[] = [];
  let selectedRecordCount = 0;
  for (const group of orderedGroups) {
    if (selectedRecordCount + group.recordCount > ACTIVITY_WINDOW_LIMIT) {
      truncated = true;
      break;
    }
    selectedGroups.push(group);
    selectedRecordCount += group.recordCount;
  }
  if (selectedGroups.length < orderedGroups.length) {
    truncated = true;
  }

  if (selectedGroups.length === 0) {
    return { records: [], truncated };
  }

  const expansionConditions: Prisma.VersaoSecaoTccWhereInput[] = [
    ...selectedGroups.flatMap((group) =>
      group.uuid ? [{ resumo: { contains: group.uuid } }] : [],
    ),
    ...selectedGroups.flatMap((group) =>
      group.legacyKey ? [group.legacyKey] : [],
    ),
  ];
  const records = await client.versaoSecaoTcc.findMany({
    where: { ...baseWhere, OR: expansionConditions },
    orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
    take: ACTIVITY_WINDOW_LIMIT,
    select: VERSION_ACTIVITY_SELECT,
  });

  return { records, truncated };
}

function sortActivities(events: ActivityEvent[]): ActivityEvent[] {
  return events.sort(
    (left, right) =>
      new Date(right.occurredAt).getTime() -
        new Date(left.occurredAt).getTime() ||
      compareIds(left.id, right.id),
  );
}

export async function getTccProjectActivity(
  userId: string,
  projectId: string,
  filters: ActivityFilters,
  client: TccDbClient = prisma,
) {
  await assertTccProjectAccess(client, projectId, userId, "READ_PROJECT");

  const includeProjectEvents =
    !filters.authorId &&
    !filters.sectionId &&
    includesType(filters.type, "PROJETO_CRIADO", "PROJETO_ATUALIZADO");
  const includeSectionEvents =
    !filters.authorId &&
    includesType(filters.type, "SECAO_CRIADA", "SECAO_ATUALIZADA");
  const includeRegularVersionEvents = includesType(
    filters.type,
    "VERSAO_SECAO_CRIADA",
  );
  const includeWorkflowEvents = includesType(filters.type, "TRANSICAO_WORKFLOW");
  const includeCommentEvents =
    includesType(
      filters.type,
      "COMENTARIO_CRIADO",
      "COMENTARIO_ATUALIZADO",
    ) &&
    !(filters.type === "COMENTARIO_ATUALIZADO" && filters.authorId);
  const includeFileEvents = includesType(filters.type, "ARQUIVO_ADICIONADO");

  const regularVersionWhere: Prisma.VersaoSecaoTccWhereInput = {
    secao: { projetoId: projectId },
    origem: { notIn: WORKFLOW_ORIGIN_VALUES },
    ...(filters.authorId ? { autorUsuarioId: filters.authorId } : {}),
    ...(filters.sectionId ? { secaoId: filters.sectionId } : {}),
  };

  const commentWhere: Prisma.ComentarioSecaoTccWhereInput = {
    secao: { projetoId: projectId },
    ...(filters.authorId ? { autorUsuarioId: filters.authorId } : {}),
    ...(filters.sectionId ? { secaoId: filters.sectionId } : {}),
  };
  const fileWhere: Prisma.ArquivoTccWhereInput = {
    projetoId: projectId,
    ...(filters.authorId ? { enviadoPorId: filters.authorId } : {}),
    ...(filters.sectionId ? { secaoId: filters.sectionId } : {}),
  };

  const [
    project,
    sectionRows,
    regularVersionRows,
    workflowWindow,
    commentRows,
    fileRows,
  ] = await Promise.all([
    client.projetoTcc.findUnique({
      where: { id: projectId },
      select: { id: true, criadoEm: true, atualizadoEm: true },
    }),
    includeSectionEvents
      ? client.secaoTcc.findMany({
          where: {
            projetoId: projectId,
            ...(filters.sectionId ? { id: filters.sectionId } : {}),
          },
          select: {
            id: true,
            titulo: true,
            criadoEm: true,
            atualizadoEm: true,
          },
          orderBy: [{ atualizadoEm: "desc" }, { id: "asc" }],
          take: ACTIVITY_WINDOW_QUERY_TAKE,
        })
      : Promise.resolve([]),
    includeRegularVersionEvents
      ? client.versaoSecaoTcc.findMany({
          where: regularVersionWhere,
          orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
          take: ACTIVITY_WINDOW_QUERY_TAKE,
          select: VERSION_ACTIVITY_SELECT,
        })
      : Promise.resolve([]),
    includeWorkflowEvents
      ? loadWorkflowVersionWindow(client, projectId, filters)
      : Promise.resolve({ records: [], truncated: false }),
    includeCommentEvents
      ? client.comentarioSecaoTcc.findMany({
          where: commentWhere,
          orderBy: [{ atualizadoEm: "desc" }, { id: "asc" }],
          take: ACTIVITY_WINDOW_QUERY_TAKE,
          select: {
            id: true,
            secaoId: true,
            criadoEm: true,
            atualizadoEm: true,
            secao: { select: { id: true, titulo: true } },
            autorUsuarioId: true,
            autorUsuario: { select: { id: true, nome: true } },
          },
        })
      : Promise.resolve([]),
    includeFileEvents
      ? client.arquivoTcc.findMany({
          where: fileWhere,
          orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
          take: ACTIVITY_WINDOW_QUERY_TAKE,
          select: {
            id: true,
            secaoId: true,
            categoria: true,
            criadoEm: true,
            secao: { select: { id: true, titulo: true } },
            enviadoPorId: true,
            enviadoPor: { select: { id: true, nome: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const sections = sectionRows.slice(0, ACTIVITY_WINDOW_LIMIT);
  const versions = [
    ...regularVersionRows.slice(0, ACTIVITY_WINDOW_LIMIT),
    ...workflowWindow.records,
  ];
  const comments = commentRows.slice(0, ACTIVITY_WINDOW_LIMIT);
  const files = fileRows.slice(0, ACTIVITY_WINDOW_LIMIT);
  const truncated =
    sectionRows.length > ACTIVITY_WINDOW_LIMIT ||
    regularVersionRows.length > ACTIVITY_WINDOW_LIMIT ||
    workflowWindow.truncated ||
    commentRows.length > ACTIVITY_WINDOW_LIMIT ||
    fileRows.length > ACTIVITY_WINDOW_LIMIT;

  if (!project) {
    throw new TccApiError(404, "Projeto não encontrado.");
  }

  const events: ActivityEvent[] = [];
  const addEvent = (
    event: Omit<ActivityEvent, "sections"> & {
      sections?: ActivitySection[];
    },
  ) => {
    events.push({ ...event, sections: event.sections ?? [] });
  };

  if (includeProjectEvents) {
    addEvent({
      id: `project:created:${project.id}`,
      type: "PROJETO_CRIADO",
      occurredAt: project.criadoEm.toISOString(),
      actor: null,
      actorId: null,
      summary: "Projeto criado",
    });
    if (isAfter(project.atualizadoEm, project.criadoEm)) {
      addEvent({
        id: `project:updated:${project.id}`,
        type: "PROJETO_ATUALIZADO",
        occurredAt: project.atualizadoEm.toISOString(),
        actor: null,
        actorId: null,
        summary: "Projeto atualizado",
      });
    }
  }

  if (includeSectionEvents) {
    for (const section of sections) {
      const activitySection = { id: section.id, titulo: section.titulo };
      addEvent({
        id: `section:created:${section.id}`,
        type: "SECAO_CRIADA",
        occurredAt: section.criadoEm.toISOString(),
        actor: null,
        actorId: null,
        summary: "Seção criada",
        sections: [activitySection],
      });
      if (isAfter(section.atualizadoEm, section.criadoEm)) {
        addEvent({
          id: `section:updated:${section.id}`,
          type: "SECAO_ATUALIZADA",
          occurredAt: section.atualizadoEm.toISOString(),
          actor: null,
          actorId: null,
          summary: "Seção atualizada",
          sections: [activitySection],
        });
      }
    }
  }

  const workflowEvents = new Map<
    string,
    {
      id: string;
      occurredAt: Date;
      actor: ActivityActor;
      actorId: string;
      summary: string;
      sections: Map<string, ActivitySection>;
    }
  >();

  for (const version of versions) {
    if (WORKFLOW_ORIGINS.has(version.origem)) {
      const key = workflowEventKey(version);
      const current = workflowEvents.get(key);
      if (current) {
        if (version.criadoEm < current.occurredAt) {
          current.occurredAt = version.criadoEm;
        }
        current.sections.set(version.secao.id, {
          id: version.secao.id,
          titulo: version.secao.titulo,
        });
      } else {
        workflowEvents.set(key, {
          id: key,
          occurredAt: version.criadoEm,
          actor: {
            id: version.autorUsuario.id,
            nome: version.autorUsuario.nome,
          },
          actorId: version.autorUsuarioId,
          summary: WORKFLOW_LABELS[version.origem],
          sections: new Map([
            [
              version.secao.id,
              { id: version.secao.id, titulo: version.secao.titulo },
            ],
          ]),
        });
      }
      continue;
    }

    addEvent({
      id: `version:${version.id}`,
      type: "VERSAO_SECAO_CRIADA",
      occurredAt: version.criadoEm.toISOString(),
      actor: {
        id: version.autorUsuario.id,
        nome: version.autorUsuario.nome,
      },
      actorId: version.autorUsuarioId,
      summary: `Versão ${version.numeroVersao} criada`,
      sections: [{ id: version.secao.id, titulo: version.secao.titulo }],
    });
  }

  workflowEvents.forEach((workflow) => {
    addEvent({
      id: workflow.id,
      type: "TRANSICAO_WORKFLOW",
      occurredAt: workflow.occurredAt.toISOString(),
      actor: workflow.actor,
      actorId: workflow.actorId,
      summary: workflow.summary,
      sections: Array.from(workflow.sections.values()).sort((left, right) =>
        compareIds(left.id, right.id),
      ),
    });
  });

  for (const comment of comments) {
    const section = { id: comment.secao.id, titulo: comment.secao.titulo };
    const actor = {
      id: comment.autorUsuario.id,
      nome: comment.autorUsuario.nome,
    };
    addEvent({
      id: `comment:created:${comment.id}`,
      type: "COMENTARIO_CRIADO",
      occurredAt: comment.criadoEm.toISOString(),
      actor,
      actorId: comment.autorUsuarioId,
      summary: "Comentário criado",
      sections: [section],
    });
    if (isAfter(comment.atualizadoEm, comment.criadoEm)) {
      addEvent({
        id: `comment:updated:${comment.id}`,
        type: "COMENTARIO_ATUALIZADO",
        occurredAt: comment.atualizadoEm.toISOString(),
        actor: null,
        actorId: null,
        summary: "Comentário atualizado",
        sections: [section],
      });
    }
  }

  for (const file of files) {
    addEvent({
      id: `file:added:${file.id}`,
      type: "ARQUIVO_ADICIONADO",
      occurredAt: file.criadoEm.toISOString(),
      actor: { id: file.enviadoPor.id, nome: file.enviadoPor.nome },
      actorId: file.enviadoPorId,
      summary: `Arquivo adicionado (${file.categoria})`,
      sections: file.secao
        ? [{ id: file.secao.id, titulo: file.secao.titulo }]
        : [],
    });
  }

  const filtered = sortActivities(events).filter((event) => {
    if (filters.type && event.type !== filters.type) return false;
    if (filters.authorId && event.actorId !== filters.authorId) return false;
    if (
      filters.sectionId &&
      !event.sections.some((section) => section.id === filters.sectionId)
    ) {
      return false;
    }
    return true;
  });

  const total = filtered.length;
  const offset = (filters.page - 1) * filters.pageSize;
  const items = filtered
    .slice(offset, offset + filters.pageSize)
    .map((event) => ({
      id: event.id,
      type: event.type,
      occurredAt: event.occurredAt,
      actor: event.actor,
      summary: event.summary,
      sections: event.sections,
    }));

  return {
    items,
    pagination: {
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.ceil(total / filters.pageSize),
      windowLimitPerSource: ACTIVITY_WINDOW_LIMIT,
      truncated,
      totalIsExact: !truncated,
    },
    filters: {
      type: filters.type ?? null,
      authorId: filters.authorId ?? null,
      sectionId: filters.sectionId ?? null,
    },
  };
}
