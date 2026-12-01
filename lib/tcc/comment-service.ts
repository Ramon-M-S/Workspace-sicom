import { prisma } from "../prisma";
import { TccApiError } from "./errors";
import { assertTccProjectAccess } from "./project-access";
import {
  createSectionCommentInputSchema,
  updateSectionCommentInputSchema,
} from "./api-schemas";
import { evaluateSectionAnchor } from "./section-service";

async function loadSection(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  sectionId: string,
  userId: string,
) {
  const section = await tx.secaoTcc.findUnique({
    where: { id: sectionId },
  });
  if (!section) throw new TccApiError(404, "Seção não encontrada.");
  await assertTccProjectAccess(tx, section.projetoId, userId, "COMMENT");
  return section;
}

function withCurrentAnchor<T extends {
  escopo: string;
  blockId: string | null;
  trechoCitado: string | null;
  offsetInicio: number | null;
  offsetFim: number | null;
}>(comment: T, content: unknown) {
  if (comment.escopo !== "TRECHO") return comment;
  return {
    ...comment,
    estadoAncora: evaluateSectionAnchor(content, comment),
  };
}

export async function listTccSectionComments(
  userId: string,
  sectionId: string,
) {
  return prisma.$transaction(async (tx) => {
    const section = await loadSection(tx, sectionId, userId);
    const comments = await tx.comentarioSecaoTcc.findMany({
      where: { secaoId: sectionId },
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
    });
    return comments.map((comment) =>
      withCurrentAnchor(comment, section.conteudoJson),
    );
  });
}

export async function createTccSectionComment(
  userId: string,
  sectionId: string,
  input: unknown,
) {
  const data = createSectionCommentInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const section = await loadSection(tx, sectionId, userId);
    const estadoAncora =
      data.escopo === "TRECHO"
        ? evaluateSectionAnchor(section.conteudoJson, data)
        : "ATIVO";
    return tx.comentarioSecaoTcc.create({
      data: {
        secaoId: sectionId,
        escopo: data.escopo,
        blockId: data.blockId ?? null,
        trechoCitado: data.trechoCitado ?? null,
        offsetInicio: data.offsetInicio ?? null,
        offsetFim: data.offsetFim ?? null,
        estadoAncora,
        conteudo: data.conteudo,
        autorUsuarioId: userId,
      },
    });
  });
}

export async function updateTccSectionComment(
  userId: string,
  sectionId: string,
  commentId: string,
  input: unknown,
) {
  const data = updateSectionCommentInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const section = await loadSection(tx, sectionId, userId);
    const comment = await tx.comentarioSecaoTcc.findFirst({
      where: { id: commentId, secaoId: sectionId },
    });
    if (!comment) throw new TccApiError(404, "Comentário não encontrado.");
    const modifiesComment =
      data.conteudo !== undefined ||
      data.estadoAncora !== undefined ||
      data.blockId !== undefined ||
      data.trechoCitado !== undefined ||
      data.offsetInicio !== undefined ||
      data.offsetFim !== undefined;
    if (comment.autorUsuarioId !== userId && modifiesComment) {
      await assertTccProjectAccess(
        tx,
        section.projetoId,
        userId,
        "EDIT_SECTIONS",
      );
    }

    const next = {
      escopo: comment.escopo,
      conteudo: data.conteudo ?? comment.conteudo,
      blockId: data.blockId === undefined ? comment.blockId : data.blockId,
      trechoCitado:
        data.trechoCitado === undefined
          ? comment.trechoCitado
          : data.trechoCitado,
      offsetInicio:
        data.offsetInicio === undefined
          ? comment.offsetInicio
          : data.offsetInicio,
      offsetFim:
        data.offsetFim === undefined ? comment.offsetFim : data.offsetFim,
    };
    const validated = createSectionCommentInputSchema.parse(next);
    const updateData = {
      ...(data.conteudo === undefined ? {} : { conteudo: data.conteudo }),
      ...(data.resolvido === undefined ? {} : { resolvido: data.resolvido }),
      ...(data.blockId === undefined ? {} : { blockId: data.blockId }),
      ...(data.trechoCitado === undefined
        ? {}
        : { trechoCitado: data.trechoCitado }),
      ...(data.offsetInicio === undefined
        ? {}
        : { offsetInicio: data.offsetInicio }),
      ...(data.offsetFim === undefined ? {} : { offsetFim: data.offsetFim }),
      estadoAncora:
        validated.escopo === "TRECHO"
          ? evaluateSectionAnchor(section.conteudoJson, validated)
          : (data.estadoAncora ?? comment.estadoAncora),
    };
    return tx.comentarioSecaoTcc.update({
      where: { id: commentId },
      data: updateData,
    });
  });
}

export async function deleteTccSectionComment(
  userId: string,
  sectionId: string,
  commentId: string,
) {
  return prisma.$transaction(async (tx) => {
    const section = await loadSection(tx, sectionId, userId);
    const comment = await tx.comentarioSecaoTcc.findFirst({
      where: { id: commentId, secaoId: sectionId },
      select: { id: true, autorUsuarioId: true },
    });
    if (!comment) throw new TccApiError(404, "Comentário não encontrado.");
    if (comment.autorUsuarioId !== userId) {
      await assertTccProjectAccess(
        tx,
        section.projetoId,
        userId,
        "EDIT_SECTIONS",
      );
    }
    return tx.comentarioSecaoTcc.delete({ where: { id: commentId } });
  });
}
