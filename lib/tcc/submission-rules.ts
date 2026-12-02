import {
  institutionalModelDefinitionSchema,
  type SectionDefinition,
} from "./model-definition.schema";
import { evaluateCondition } from "./condition-evaluator";
import { editorDocumentSchema } from "./editor-document.schema";

type SectionStatus =
  | "RASCUNHO"
  | "EM_ANDAMENTO"
  | "EM_REVISAO"
  | "CONCLUIDA"
  | "ARQUIVADA";

export interface SubmissionSection {
  id: string;
  projetoId: string;
  secaoPaiId: string | null;
  ordem: number;
  titulo: string;
  categoria: string;
  status: SectionStatus;
  concluida: boolean;
  conteudoJson: unknown;
  comentarios: Array<{
    id: string;
    conteudo: string;
    resolvido: boolean;
  }>;
}

export interface SubmissionReadinessInput {
  snapshot: unknown;
  project: {
    titulo: string;
    subtitulo: string | null;
    instituicao: string | null;
    programa: string | null;
    cidade: string | null;
    anoConclusao: number | null;
  };
  authors: Array<{ nome: string; email: string | null }>;
  sections: SubmissionSection[];
  validFileIds: ReadonlySet<string>;
}

export interface SubmissionIssue {
  codigo:
    | "SECAO_AUSENTE"
    | "SECAO_INESPERADA"
    | "SECAO_DIVERGENTE"
    | "SECAO_NAO_CONCLUIDA"
    | "TEXTO_INSUFICIENTE"
    | "ARQUIVO_INSUFICIENTE"
    | "DOCUMENTO_INVALIDO"
    | "ARQUIVO_INVALIDO"
    | "COMENTARIO_PENDENTE";
  mensagem: string;
  secaoId?: string;
  comentarioId?: string;
  bloqueiaSubmissao: boolean;
}

export interface SubmissionSectionResult {
  chave: string;
  titulo: string;
  secaoId: string | null;
  obrigatoria: boolean;
  aplicavel: boolean;
  completa: boolean;
  criterios: {
    secaoConcluida: boolean;
    conteudoValido: boolean;
    caracteresMinimosAtendidos: boolean;
    referenciasMinimasAtendidas: boolean;
    referenciasValidas: boolean;
  };
  pendencias: SubmissionIssue[];
  subsecoes: SubmissionSectionResult[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sectionText(input: unknown): string {
  const parsed = editorDocumentSchema.safeParse(input);
  if (!parsed.success) return "";

  const visit = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(visit).join("");
    if (!isRecord(value)) return "";
    if (value.type === "text" && typeof value.text === "string") {
      return value.text;
    }
    return ["blocks", "content", "items", "rows", "cells"]
      .map((key) => visit(value[key]))
      .join("");
  };

  return visit(parsed.data.blocks);
}

function referencedFileIds(input: unknown): string[] {
  const parsed = editorDocumentSchema.safeParse(input);
  if (!parsed.success) return [];
  const references: string[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isRecord(value)) return;
    if (
      ["image", "attachment", "fileRef"].includes(String(value.type))
    ) {
      const fileId = value.fileId ?? value.attachmentId;
      if (typeof fileId === "string") references.push(fileId);
      return;
    }
    for (const key of ["blocks", "content", "items", "rows", "cells"]) {
      visit(value[key]);
    }
  };
  visit(parsed.data.blocks);
  return references;
}

function createRenderData(input: SubmissionReadinessInput) {
  const byParent = new Map<string | null, SubmissionSection[]>();
  for (const section of input.sections) {
    const siblings = byParent.get(section.secaoPaiId) ?? [];
    siblings.push(section);
    byParent.set(section.secaoPaiId, siblings);
  }
  byParent.forEach((siblings) => {
    siblings.sort((left, right) => left.ordem - right.ordem || left.id.localeCompare(right.id));
  });

  const sections: Array<{ key: string; title: string; content: string }> = [];
  const visit = (
    definitions: SectionDefinition[],
    parentId: string | null,
  ) => {
    const actual = byParent.get(parentId) ?? [];
    const orderedDefinitions = [...definitions].sort(
      (left, right) => left.order - right.order,
    );
    orderedDefinitions.forEach((definition, index) => {
      const section = actual[index];
      if (section) {
        sections.push({
          key: definition.key,
          title: definition.title,
          content: sectionText(section.conteudoJson),
        });
        visit(definition.subsections, section.id);
      }
    });
  };

  const snapshot = institutionalModelDefinitionSchema.parse(input.snapshot);
  visit(snapshot.sections, null);
  return {
    project: {
      title: input.project.titulo,
      ...(input.project.subtitulo === null
        ? {}
        : { subtitle: input.project.subtitulo }),
      ...(input.project.instituicao === null
        ? {}
        : { institution: input.project.instituicao }),
      ...(input.project.programa === null
        ? {}
        : { program: input.project.programa }),
      ...(input.project.cidade === null ? {} : { city: input.project.cidade }),
      ...(input.project.anoConclusao === null
        ? {}
        : { year: input.project.anoConclusao }),
    },
    authors: input.authors.map((author) => ({
      name: author.nome,
      ...(author.email === null ? {} : { email: author.email }),
    })),
    sections,
  };
}

export function evaluateSubmissionReadiness(
  input: SubmissionReadinessInput,
) {
  const snapshot = institutionalModelDefinitionSchema.parse(input.snapshot);
  const renderData = createRenderData(input);
  const byParent = new Map<string | null, SubmissionSection[]>();
  for (const section of input.sections) {
    const siblings = byParent.get(section.secaoPaiId) ?? [];
    siblings.push(section);
    byParent.set(section.secaoPaiId, siblings);
  }
  byParent.forEach((siblings) => {
    siblings.sort((left, right) => left.ordem - right.ordem || left.id.localeCompare(right.id));
  });

  const globalIssues: SubmissionIssue[] = [];
  const visit = (
    definitions: SectionDefinition[],
    parentId: string | null,
    parentApplicable = true,
  ): SubmissionSectionResult[] => {
    const actual = byParent.get(parentId) ?? [];
    const orderedDefinitions = [...definitions].sort(
      (left, right) => left.order - right.order,
    );
    const results = orderedDefinitions.map((definition, index) => {
      const section = actual[index] ?? null;
      const aplicavel =
        parentApplicable &&
        (definition.when === undefined ||
          evaluateCondition(definition.when, renderData));
      const required = definition.required && aplicavel;
      const pendencias: SubmissionIssue[] = [];
      const addIssue = (
        issue: Omit<SubmissionIssue, "bloqueiaSubmissao">,
      ) => {
        pendencias.push({
          ...issue,
          bloqueiaSubmissao: required,
        });
      };

      if (aplicavel && !section) {
        addIssue({
          codigo: "SECAO_AUSENTE",
          mensagem: `A seção "${definition.title}" não existe no projeto.`,
        });
      }

      const metadataMatches =
        section !== null &&
        section.titulo === definition.title &&
        section.categoria === definition.category;
      if (aplicavel && section && !metadataMatches) {
        addIssue({
          codigo: "SECAO_DIVERGENTE",
          mensagem: `A seção "${definition.title}" diverge do snapshot do modelo.`,
          secaoId: section.id,
        });
      }

      const parsedDocument = section
        ? editorDocumentSchema.safeParse(section.conteudoJson)
        : null;
      if (aplicavel && section && parsedDocument && !parsedDocument.success) {
        pendencias.push({
          codigo: "DOCUMENTO_INVALIDO",
          mensagem: `O conteúdo da seção "${definition.title}" não é válido.`,
          secaoId: section.id,
          bloqueiaSubmissao: true,
        });
      }

      const referenceIds = section
        ? referencedFileIds(section.conteudoJson)
        : [];
      for (const fileId of referenceIds) {
        if (!input.validFileIds.has(fileId)) {
          pendencias.push({
            codigo: "ARQUIVO_INVALIDO",
            mensagem: `A referência de arquivo "${fileId}" não pertence ao projeto.`,
            secaoId: section?.id,
            bloqueiaSubmissao: true,
          });
        }
      }

      const text = section ? sectionText(section.conteudoJson) : "";
      const criteria = definition.completion ?? {};
      const secaoConcluida =
        section?.concluida === true && section.status === "CONCLUIDA";
      const caracteresMinimosAtendidos =
        text.trim().length >= (criteria.minimumTextCharacters ?? 0);
      const referenciasMinimasAtendidas =
        referenceIds.length >= (criteria.minimumFileReferences ?? 0);

      if (aplicavel && required && section && !secaoConcluida) {
        addIssue({
          codigo: "SECAO_NAO_CONCLUIDA",
          mensagem: `A seção "${definition.title}" ainda não foi concluída.`,
          secaoId: section.id,
        });
      }
      if (aplicavel && !caracteresMinimosAtendidos) {
        addIssue({
          codigo: "TEXTO_INSUFICIENTE",
          mensagem: `A seção "${definition.title}" não atende ao mínimo configurado de caracteres.`,
          secaoId: section?.id,
        });
      }
      if (aplicavel && !referenciasMinimasAtendidas) {
        addIssue({
          codigo: "ARQUIVO_INSUFICIENTE",
          mensagem: `A seção "${definition.title}" não atende ao mínimo configurado de referências a arquivos.`,
          secaoId: section?.id,
        });
      }

      const subsections = visit(
        definition.subsections,
        section?.id ?? `missing:${definition.key}`,
        aplicavel,
      );
      const conteudoValido = parsedDocument?.success === true;
      const referenciasValidas = referenceIds.every((fileId) =>
        input.validFileIds.has(fileId),
      );
      const criteriaMet =
        secaoConcluida &&
        conteudoValido &&
        caracteresMinimosAtendidos &&
        referenciasMinimasAtendidas &&
        referenciasValidas;
      return {
        chave: definition.key,
        titulo: definition.title,
        secaoId: section?.id ?? null,
        obrigatoria: definition.required,
        aplicavel,
        completa: !aplicavel || (!required ? criteriaMet : criteriaMet && metadataMatches),
        criterios: {
          secaoConcluida,
          conteudoValido,
          caracteresMinimosAtendidos,
          referenciasMinimasAtendidas,
          referenciasValidas,
        },
        pendencias,
        subsecoes: subsections,
      };
    });

    if (actual.length > orderedDefinitions.length) {
      for (const extra of actual.slice(orderedDefinitions.length)) {
        globalIssues.push({
          codigo: "SECAO_INESPERADA",
          mensagem: `A seção "${extra.titulo}" não existe no snapshot do modelo.`,
          secaoId: extra.id,
          bloqueiaSubmissao: true,
        });
      }
    }
    return results;
  };

  const secoes = visit(snapshot.sections, null);
  const collectSectionIssues = (
    sections: SubmissionSectionResult[],
  ): SubmissionIssue[] =>
    sections.flatMap((section) => [
      ...section.pendencias,
      ...collectSectionIssues(section.subsecoes),
    ]);
  const pendencias = [
    ...globalIssues,
    ...collectSectionIssues(secoes),
  ];
  for (const section of input.sections) {
    for (const comment of section.comentarios) {
      if (comment.resolvido) continue;
      pendencias.push({
        codigo: "COMENTARIO_PENDENTE",
        mensagem: comment.conteudo,
        secaoId: section.id,
        comentarioId: comment.id,
        bloqueiaSubmissao: true,
      });
    }
  }

  return {
    apto: pendencias.every((issue) => !issue.bloqueiaSubmissao),
    secoes,
    pendencias,
  };
}
