import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../prisma";
import { TccApiError } from "./errors";
import { assertTccProjectAccess } from "./project-access";
import {
  extractEditorFileReferences,
  extractEditorBlockReferences,
  type EditorDocument,
  editorDocumentSchema,
} from "./editor-document.schema";
import {
  createSectionVersionInputSchema,
  restoreSectionVersionInputSchema,
  updateSectionInputSchema,
} from "./api-schemas";
import { toPrismaJsonObject } from "./prisma-json";
import { buildSectionTree } from "./project-service";
import { assertTccProjectSectionsEditable } from "./workflow-service";

type TccDbClient = Prisma.TransactionClient | typeof prisma;

function parseDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TccApiError(400, "Data inválida.");
  return date;
}

async function loadSection(
  client: TccDbClient,
  sectionId: string,
  userId: string,
  permission: "READ_PROJECT" | "EDIT_SECTIONS",
) {
  const section = await client.secaoTcc.findUnique({
    where: { id: sectionId },
  });
  if (!section) throw new TccApiError(404, "Seção não encontrada.");
  await assertTccProjectAccess(client, section.projetoId, userId, permission);
  return section;
}

async function assertFileReferencesBelongToProject(
  client: TccDbClient,
  projectId: string,
  content: EditorDocument,
): Promise<void> {
  const references = extractEditorFileReferences(content);
  const fileIds = Array.from(
    new Set(
      references.flatMap((reference) =>
        [reference.fileId, reference.attachmentId].filter(
          (id): id is string => id !== undefined,
        ),
      ),
    ),
  );
  if (fileIds.length === 0) return;
  const files = await client.arquivoTcc.findMany({
    where: { id: { in: fileIds }, projetoId: projectId },
    select: { id: true },
  });
  if (files.length !== fileIds.length) {
    throw new TccApiError(400, "O documento referencia arquivos inválidos.");
  }
}

async function createSnapshot(
  client: TccDbClient,
  section: {
    id: string;
    revisaoAtual: number;
    conteudoJson: Prisma.JsonValue;
  },
  userId: string,
  origem: string,
  resumo?: string | null,
) {
  const latest = await client.versaoSecaoTcc.findFirst({
    where: { secaoId: section.id },
    orderBy: { numeroVersao: "desc" },
    select: { numeroVersao: true },
  });
  return client.versaoSecaoTcc.create({
    data: {
      secaoId: section.id,
      numeroVersao: (latest?.numeroVersao ?? 0) + 1,
      revisaoBase: section.revisaoAtual,
      conteudoJson: toPrismaJsonObject(section.conteudoJson),
      origem,
      resumo: resumo ?? null,
      autorUsuarioId: userId,
    },
  });
}

async function currentSectionOrConflict(
  client: TccDbClient,
  sectionId: string,
): Promise<never> {
  const current = await client.secaoTcc.findUnique({
    where: { id: sectionId },
  });
  if (!current) throw new TccApiError(404, "Seção não encontrada.");
  throw new TccApiError(409, "A seção foi alterada por outra pessoa.", {
    estadoAtual: current,
  });
}

export async function listTccSections(userId: string, projectId: string) {
  return prisma.$transaction(async (tx) => {
    await assertTccProjectAccess(tx, projectId, userId, "READ_PROJECT");
    const sections = await tx.secaoTcc.findMany({
      where: { projetoId: projectId },
      orderBy: [{ secaoPaiId: "asc" }, { ordem: "asc" }],
    });
    return buildSectionTree(sections);
  });
}

export async function getTccSection(userId: string, sectionId: string) {
  return prisma.$transaction(async (tx) => {
    return loadSection(tx, sectionId, userId, "READ_PROJECT");
  });
}

export async function updateTccSection(
  userId: string,
  sectionId: string,
  input: unknown,
) {
  const data = updateSectionInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const current = await loadSection(tx, sectionId, userId, "EDIT_SECTIONS");
    if (current.revisaoAtual !== data.revisaoEsperada) {
      return currentSectionOrConflict(tx, sectionId);
    }
    await assertTccProjectSectionsEditable(tx, current.projetoId);
    if (
      data.dataInicioPrevista !== undefined &&
      data.dataEntregaPrevista !== undefined &&
      data.dataInicioPrevista &&
      data.dataEntregaPrevista &&
      new Date(data.dataInicioPrevista) > new Date(data.dataEntregaPrevista)
    ) {
      throw new TccApiError(400, "A data inicial deve ser anterior à data de entrega.");
    }
    const start =
      data.dataInicioPrevista === undefined
        ? current.dataInicioPrevista
        : parseDate(data.dataInicioPrevista);
    const end =
      data.dataEntregaPrevista === undefined
        ? current.dataEntregaPrevista
        : parseDate(data.dataEntregaPrevista);
    if (start && end && start > end) {
      throw new TccApiError(400, "A data inicial deve ser anterior à data de entrega.");
    }
    if (data.conteudoJson) {
      await assertFileReferencesBelongToProject(
        tx,
        current.projetoId,
        data.conteudoJson,
      );
    }

    const updateData: Prisma.SecaoTccUpdateManyMutationInput = {
      revisaoAtual: { increment: 1 },
      ...(data.titulo === undefined ? {} : { titulo: data.titulo }),
      ...(data.categoria === undefined ? {} : { categoria: data.categoria }),
      ...(data.modo === undefined ? {} : { modo: data.modo }),
      ...(data.conteudoJson === undefined
        ? {}
        : { conteudoJson: toPrismaJsonObject(data.conteudoJson) }),
      ...(data.status === undefined ? {} : { status: data.status }),
      ...(data.concluida === undefined ? {} : { concluida: data.concluida }),
      ...(data.dataInicioPrevista === undefined
        ? {}
        : { dataInicioPrevista: parseDate(data.dataInicioPrevista) }),
      ...(data.dataEntregaPrevista === undefined
        ? {}
        : { dataEntregaPrevista: parseDate(data.dataEntregaPrevista) }),
    };
    const changed = await tx.secaoTcc.updateMany({
      where: {
        id: sectionId,
        projetoId: current.projetoId,
        revisaoAtual: data.revisaoEsperada,
      },
      data: updateData,
    });
    if (changed.count !== 1) return currentSectionOrConflict(tx, sectionId);

    const updated = await tx.secaoTcc.findUniqueOrThrow({
      where: { id: sectionId },
    });
    if (
      data.conteudoJson !== undefined ||
      data.status !== undefined ||
      data.concluida !== undefined
    ) {
      await createSnapshot(tx, current, userId, "ATUALIZACAO");
    }
    if (data.conteudoJson !== undefined) {
      const comments = await tx.comentarioSecaoTcc.findMany({
        where: { secaoId: sectionId, escopo: "TRECHO" },
      });
      for (const comment of comments) {
        await tx.comentarioSecaoTcc.update({
          where: { id: comment.id },
          data: {
            estadoAncora: evaluateSectionAnchor(
              data.conteudoJson,
              comment,
            ),
          },
        });
      }
    }
    return updated;
  });
}

export function evaluateSectionAnchor(
  content: unknown,
  anchor: {
    blockId?: string | null;
    trechoCitado?: string | null;
    offsetInicio?: number | null;
    offsetFim?: number | null;
  },
): "ATIVO" | "TEXTO_ALTERADO" | "BLOCO_REMOVIDO" {
  const blockId = anchor.blockId ?? null;
  const trechoCitado = anchor.trechoCitado ?? null;
  const offsetInicio = anchor.offsetInicio ?? null;
  const offsetFim = anchor.offsetFim ?? null;
  if (!blockId) return "BLOCO_REMOVIDO";
  const blocks = extractEditorBlockReferences(content);
  const targetExists = blocks.some((block) => block.blockId === blockId);
  if (!targetExists) return "BLOCO_REMOVIDO";

  const document = editorDocumentSchema.parse(content);
  const textByBlock = new Map<string, string>();
  const visit = (value: unknown): string => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map(visit).join("");
    if (value === null || typeof value !== "object") return "";
    const record = value as Record<string, unknown>;
    let text = "";
    if (record.type === "text" && typeof record.text === "string") {
      text = record.text;
    } else if (record.type === "hardBreak") {
      text = "\n";
    } else {
      text = Object.entries(record)
        .filter(([key]) =>
          ["content", "items", "rows", "cells"].includes(key),
        )
        .map(([, child]) => visit(child))
        .join("");
    }
    if (typeof record.blockId === "string") {
      textByBlock.set(record.blockId, text);
    }
    return text;
  };
  visit(document.blocks);
  const text = textByBlock.get(blockId);
  if (text === undefined) return "BLOCO_REMOVIDO";
  if (
    (offsetInicio !== null && offsetInicio > text.length) ||
    (offsetFim !== null && offsetFim > text.length) ||
    (offsetInicio !== null &&
      offsetFim !== null &&
      trechoCitado !== null &&
      text.slice(offsetInicio, offsetFim) !== trechoCitado)
  ) {
    return "TEXTO_ALTERADO";
  }
  if (trechoCitado && !text.includes(trechoCitado)) {
    return "TEXTO_ALTERADO";
  }
  return "ATIVO";
}

export async function listTccSectionVersions(
  userId: string,
  sectionId: string,
) {
  return prisma.$transaction(async (tx) => {
    await loadSection(tx, sectionId, userId, "READ_PROJECT");
    return tx.versaoSecaoTcc.findMany({
      where: { secaoId: sectionId },
      orderBy: { numeroVersao: "desc" },
    });
  });
}

export async function getTccSectionVersion(
  userId: string,
  sectionId: string,
  versionId: string,
) {
  return prisma.$transaction(async (tx) => {
    await loadSection(tx, sectionId, userId, "READ_PROJECT");
    const version = await tx.versaoSecaoTcc.findFirst({
      where: { id: versionId, secaoId: sectionId },
    });
    if (!version) throw new TccApiError(404, "Versão não encontrada.");
    return version;
  });
}

export async function createTccSectionVersion(
  userId: string,
  sectionId: string,
  input: unknown,
) {
  const data = createSectionVersionInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const section = await loadSection(tx, sectionId, userId, "EDIT_SECTIONS");
    return createSnapshot(tx, section, userId, "MANUAL", data.resumo);
  });
}

export async function restoreTccSectionVersion(
  userId: string,
  sectionId: string,
  versionId: string,
  input: unknown,
) {
  const data = restoreSectionVersionInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const current = await loadSection(tx, sectionId, userId, "EDIT_SECTIONS");
    if (current.revisaoAtual !== data.revisaoEsperada) {
      return currentSectionOrConflict(tx, sectionId);
    }
    await assertTccProjectSectionsEditable(tx, current.projetoId);
    const version = await tx.versaoSecaoTcc.findFirst({
      where: { id: versionId, secaoId: sectionId },
    });
    if (!version) throw new TccApiError(404, "Versão não encontrada.");
    const content = editorDocumentSchema.parse(version.conteudoJson);
    await assertFileReferencesBelongToProject(tx, current.projetoId, content);
    const changed = await tx.secaoTcc.updateMany({
      where: {
        id: sectionId,
        projetoId: current.projetoId,
        revisaoAtual: data.revisaoEsperada,
      },
      data: {
        conteudoJson: toPrismaJsonObject(content),
        revisaoAtual: { increment: 1 },
      },
    });
    if (changed.count !== 1) return currentSectionOrConflict(tx, sectionId);
    await createSnapshot(
      tx,
      current,
      userId,
      "RESTAURACAO_SEGURANCA",
      data.resumo,
    );
    const restored = await tx.secaoTcc.findUniqueOrThrow({
      where: { id: sectionId },
    });
    const comments = await tx.comentarioSecaoTcc.findMany({
      where: { secaoId: sectionId, escopo: "TRECHO" },
    });
    for (const comment of comments) {
      await tx.comentarioSecaoTcc.update({
        where: { id: comment.id },
        data: { estadoAncora: evaluateSectionAnchor(content, comment) },
      });
    }
    return restored;
  });
}
