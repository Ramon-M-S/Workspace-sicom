import { createHash } from "node:crypto";
import { prisma } from "../prisma";
import { evaluateCondition } from "./condition-evaluator";
import { assertTccProjectAccess } from "./project-access";
import {
  editorDocumentSchema,
  type EditorBlock,
  type EditorDocument,
  type EditorNode,
} from "./editor-document.schema";
import { TccApiError } from "./errors";
import { composeInstitutionalModel } from "./composer";
import {
  institutionalModelDefinitionSchema,
  type SectionDefinition,
} from "./model-definition.schema";
import {
  evaluateSubmissionReadiness,
  type SubmissionSection,
} from "./submission-rules";
import { getWorkflowState } from "./workflow-service";

type ExportMode = "draft" | "official";

export interface TccDocumentFile {
  id: string;
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
  categoria: string;
  secaoId: string | null;
  criadoEm: string;
}

export interface AssembledTccSection {
  key: string;
  id: string | null;
  title: string;
  category: string;
  mode: SectionDefinition["mode"];
  order: number;
  numbered: boolean;
  numberLabel: string | null;
  required: boolean;
  applicable: boolean;
  complete: boolean;
  documentValid: boolean;
  plainText: string;
  blocks: EditorBlock[];
  attachmentIds: string[];
  children: AssembledTccSection[];
}

export interface TccConsolidatedDocument {
  schemaVersion: 1;
  project: {
    title: string;
    subtitle: string | null;
    abstract: string | null;
    keywords: string[];
    institution: string | null;
    course: string | null;
    program: string | null;
    campus: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    completionYear: number | null;
  };
  model: {
    id: string;
    name: string;
    version: number;
    formatting: ReturnType<typeof composeInstitutionalModel>["formatting"];
  };
  workflow: { state: string };
  authors: Array<{
    name: string;
    email: string | null;
    registration: string | null;
    course: string | null;
    institution: string | null;
  }>;
  members: Array<{ name: string; role: string }>;
  sections: AssembledTccSection[];
  automaticElements: ReturnType<
    typeof composeInstitutionalModel
  >["automaticElements"];
  files: TccDocumentFile[];
  readiness: ReturnType<typeof evaluateSubmissionReadiness>;
  statistics: {
    sections: number;
    blocks: number;
    characters: number;
    attachments: number;
  };
  digest: string;
}

function nodeText(node: EditorNode): string {
  switch (node.type) {
    case "text":
      return node.text;
    case "hardBreak":
      return "\n";
    case "paragraph":
    case "heading":
    case "blockquote":
    case "tableCell":
      return node.content.map(nodeText).join("");
    case "listItem":
      return node.content.map(nodeText).join("");
    case "bulletList":
    case "orderedList":
      return node.items.map(nodeText).join("\n");
    case "table":
      return node.rows.map(nodeText).join("\n");
    case "tableRow":
      return node.cells.map(nodeText).join("\t");
    case "image":
      return node.caption ?? "";
    case "attachment":
      return node.caption ?? node.displayName;
    case "fileRef":
      return node.label ?? "";
    default: {
      const exhaustive: never = node;
      throw new TypeError(`Nó editorial não suportado: ${String(exhaustive)}`);
    }
  }
}

function documentText(document: EditorDocument): string {
  return document.blocks
    .map(nodeText)
    .filter((text) => text.length > 0)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function collectFileReferences(
  nodes: EditorNode[],
  references: string[] = [],
): string[] {
  for (const node of nodes) {
    if (
      node.type === "image" ||
      node.type === "attachment" ||
      node.type === "fileRef"
    ) {
      const fileId = node.fileId ?? node.attachmentId;
      if (!fileId) {
        throw new TypeError("Referência de arquivo sem identificador.");
      }
      references.push(fileId);
      continue;
    }
    switch (node.type) {
      case "text":
      case "hardBreak":
        break;
      case "paragraph":
      case "heading":
      case "blockquote":
      case "listItem":
      case "tableCell":
        collectFileReferences(node.content, references);
        break;
      case "bulletList":
      case "orderedList":
        collectFileReferences(node.items, references);
        break;
      case "table":
        collectFileReferences(node.rows, references);
        break;
      case "tableRow":
        collectFileReferences(node.cells, references);
        break;
      default: {
        const exhaustive: never = node;
        throw new TypeError(`Nó editorial não suportado: ${String(exhaustive)}`);
      }
    }
  }
  return references;
}

function normalizeText(value: string): string {
  return value.replace(/\r\n?/g, "\n").normalize("NFC");
}

function formatSectionNumber(value: number, style: "none" | "decimal" | "roman-lower" | "roman-upper"): string | null {
  if (style === "none") return null;
  if (style === "decimal") return String(value);
  const numerals: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let remainder = value;
  let result = "";
  for (const [amount, numeral] of numerals) {
    while (remainder >= amount) {
      result += numeral;
      remainder -= amount;
    }
  }
  return style === "roman-lower" ? result.toLowerCase() : result;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value
      .map((item) => (item === undefined ? "null" : canonicalJson(item)))
      .join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function modelDocumentText(document: EditorDocument): string {
  const visit = (nodes: EditorNode[]): string =>
    nodes
      .map((node) => {
        if (node.type === "text") return node.text;
        switch (node.type) {
          case "paragraph":
          case "heading":
          case "blockquote":
          case "listItem":
          case "tableCell":
            return visit(node.content);
          case "bulletList":
          case "orderedList":
            return visit(node.items);
          case "table":
            return visit(node.rows);
          case "tableRow":
            return visit(node.cells);
          default:
            return "";
        }
      })
      .join("");
  return visit(document.blocks);
}

function buildRenderData(
  definitions: SectionDefinition[],
  sections: Array<{
    id: string;
    secaoPaiId: string | null;
    ordem: number;
    conteudoJson: unknown;
  }>,
  project: {
    titulo: string;
    subtitulo: string | null;
    instituicao: string | null;
    programa: string | null;
    cidade: string | null;
    anoConclusao: number | null;
  },
  authors: Array<{ nome: string; email: string | null }>,
) {
  const byParent = new Map<string | null, typeof sections>();
  for (const section of sections) {
    const siblings = byParent.get(section.secaoPaiId) ?? [];
    siblings.push(section);
    byParent.set(section.secaoPaiId, siblings);
  }
  byParent.forEach((siblings) => {
    siblings.sort(
      (left, right) =>
        left.ordem - right.ordem || left.id.localeCompare(right.id),
    );
  });

  const modelSections: Array<{ key: string; title: string; content: string }> =
    [];
  const visit = (
    currentDefinitions: SectionDefinition[],
    parentId: string | null,
  ) => {
    const actual = byParent.get(parentId) ?? [];
    const orderedDefinitions = currentDefinitions
      .map((definition, index) => ({ definition, index }))
      .sort(
        (left, right) =>
          left.definition.order - right.definition.order ||
          left.index - right.index,
      );
    orderedDefinitions.forEach(({ definition }, index) => {
      const section = actual[index];
      if (section) {
        const parsed = editorDocumentSchema.safeParse(section.conteudoJson);
        modelSections.push({
          key: definition.key,
          title: definition.title,
          content: parsed.success ? modelDocumentText(parsed.data) : "",
        });
        visit(definition.subsections, section.id);
      }
    });
  };
  visit(definitions, null);

  return {
    project: {
      title: project.titulo,
      ...(project.subtitulo === null ? {} : { subtitle: project.subtitulo }),
      ...(project.instituicao === null
        ? {}
        : { institution: project.instituicao }),
      ...(project.programa === null ? {} : { program: project.programa }),
      ...(project.cidade === null ? {} : { city: project.cidade }),
      ...(project.anoConclusao === null ? {} : { year: project.anoConclusao }),
    },
    authors: authors.map((author) => ({
      name: author.nome,
      ...(author.email === null ? {} : { email: author.email }),
    })),
    sections: modelSections,
  };
}

export interface TccDocumentAssemblyInput {
  project: {
    id: string;
    versaoModeloId: string;
    snapshotModeloJson: unknown;
    titulo: string;
    subtitulo: string | null;
    resumo: string | null;
    palavrasChave: string[];
    instituicao: string | null;
    curso: string | null;
    programa: string | null;
    campus: string | null;
    cidade: string | null;
    estado: string | null;
    pais: string | null;
    anoConclusao: number | null;
    versaoModelo: {
      numeroVersao: number;
      modeloInstitucional: { nome: string };
    };
    autores: Array<{
      nome: string;
      email: string | null;
      matricula: string | null;
      curso: string | null;
      instituicao: string | null;
    }>;
    membros: Array<{
      papel: string;
      usuario: { nome: string };
    }>;
  };
  sections: SubmissionSection[];
  files: Array<{
    id: string;
    nomeOriginal: string;
    mimeType: string;
    tamanhoBytes: bigint;
    categoria: string;
    secaoId: string | null;
    criadoEm: Date;
  }>;
  workflowState: string;
}

export function buildTccConsolidatedDocument(
  input: TccDocumentAssemblyInput,
  mode: ExportMode = "draft",
): TccConsolidatedDocument {
  const snapshot = institutionalModelDefinitionSchema.safeParse(
    input.project.snapshotModeloJson,
  );
  if (!snapshot.success) {
    throw new TccApiError(409, "O snapshot do modelo do projeto é inválido.");
  }
  const validFileIds = new Set(input.files.map((file) => file.id));
  const readiness = evaluateSubmissionReadiness({
    snapshot: snapshot.data,
    project: {
      titulo: input.project.titulo,
      subtitulo: input.project.subtitulo,
      instituicao: input.project.instituicao,
      programa: input.project.programa,
      cidade: input.project.cidade,
      anoConclusao: input.project.anoConclusao,
    },
    authors: input.project.autores,
    sections: input.sections,
    validFileIds,
  });
  if (mode === "official" && input.workflowState !== "APROVADO") {
    throw new TccApiError(
      409,
      "A exportação oficial exige que o projeto esteja aprovado.",
      { estado: input.workflowState },
    );
  }
  if (
    mode === "official" &&
    (!readiness.apto || readiness.pendencias.length > 0)
  ) {
    throw new TccApiError(
      409,
      "A exportação oficial está bloqueada por pendências de prontidão.",
      { readiness },
    );
  }

  const fileMetadata: TccDocumentFile[] = input.files
    .map((file) => ({
      id: file.id,
      nomeOriginal: file.nomeOriginal,
      mimeType: file.mimeType,
      tamanhoBytes: Number(file.tamanhoBytes),
      categoria: file.categoria,
      secaoId: file.secaoId,
      criadoEm: file.criadoEm.toISOString(),
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  const filesById = new Map(fileMetadata.map((file) => [file.id, file]));

  const modelData = buildRenderData(
    snapshot.data.sections,
    input.sections,
    input.project,
    input.project.autores,
  );
  const composed = composeInstitutionalModel(snapshot.data, modelData);

  const byParent = new Map<string | null, typeof input.sections>();
  for (const section of input.sections) {
    const siblings = byParent.get(section.secaoPaiId) ?? [];
    siblings.push(section);
    byParent.set(section.secaoPaiId, siblings);
  }
  byParent.forEach((siblings) => {
    siblings.sort(
      (left, right) =>
        left.ordem - right.ordem || left.id.localeCompare(right.id),
    );
  });
  const buildSections = (
    definitions: SectionDefinition[],
    parentId: string | null,
    parentApplicable = true,
  ): AssembledTccSection[] => {
    const actual = byParent.get(parentId) ?? [];
    const orderedDefinitions = definitions
      .map((definition, index) => ({ definition, index }))
      .sort(
        (left, right) =>
          left.definition.order - right.definition.order ||
          left.index - right.index,
      );
    let numberOffset = 0;
    return orderedDefinitions.flatMap(({ definition }, index) => {
      const section = actual[index] ?? null;
      const applicable =
        parentApplicable &&
        (definition.when === undefined ||
          evaluateCondition(definition.when, modelData));
      if (!applicable) return [];

      const parsed = section
        ? editorDocumentSchema.safeParse(section.conteudoJson)
        : null;
      const document = parsed?.success ? parsed.data : null;
      const attachmentIds = document
        ? Array.from(new Set(collectFileReferences(document.blocks)))
        : [];
      const plainText = document ? normalizeText(documentText(document)) : "";
      const readinessSection = findReadinessSection(
        readiness.secoes,
        definition.key,
      );
      const hasNumber =
        definition.numbered &&
        snapshot.data.formatting.numbering.enabled &&
        snapshot.data.formatting.numbering.style !== "none";
      const numberLabel = hasNumber
        ? formatSectionNumber(
            snapshot.data.formatting.numbering.startAt + numberOffset,
            snapshot.data.formatting.numbering.style,
          )
        : null;
      if (hasNumber) numberOffset += 1;
      return [
        {
          key: definition.key,
          id: section?.id ?? null,
          title: definition.title,
          category: definition.category,
          mode: definition.mode,
          order: definition.order,
          numbered: hasNumber && numberLabel !== null,
          numberLabel,
          required: definition.required,
          applicable,
          complete: readinessSection?.completa ?? false,
          documentValid: parsed?.success ?? false,
          plainText,
          blocks: document?.blocks ?? [],
          attachmentIds: attachmentIds.filter((id) => filesById.has(id)),
          children: buildSections(
            definition.subsections,
            section?.id ?? `missing:${definition.key}`,
            applicable,
          ),
        },
      ];
    });
  };

  const sections = buildSections(snapshot.data.sections, null);
  const countSections = (items: AssembledTccSection[]): number =>
    items.reduce(
      (total, section) => total + 1 + countSections(section.children),
      0,
    );
  const countNestedBlocks = (nodes: EditorNode[]): number =>
    nodes.reduce((count, node) => {
      switch (node.type) {
        case "paragraph":
        case "heading":
        case "blockquote":
        case "listItem":
        case "tableCell":
          return count + 1 + countNestedBlocks(node.content);
        case "bulletList":
        case "orderedList":
          return count + 1 + countNestedBlocks(node.items);
        case "table":
          return count + 1 + countNestedBlocks(node.rows);
        case "tableRow":
          return count + 1 + countNestedBlocks(node.cells);
        default:
          return count + 1;
      }
    }, 0);
  const countBlocks = (items: AssembledTccSection[]): number =>
    items.reduce(
      (total, section) =>
        total +
        countNestedBlocks(section.blocks) +
        countBlocks(section.children),
      0,
    );
  const countCharacters = (items: AssembledTccSection[]): number =>
    items.reduce(
      (total, section) =>
        total +
        section.plainText.length +
        countCharacters(section.children),
      0,
    );
  const collectAttachmentIds = (
    items: AssembledTccSection[],
    result = new Set<string>(),
  ): Set<string> => {
    for (const section of items) {
      section.attachmentIds.forEach((id) => result.add(id));
      collectAttachmentIds(section.children, result);
    }
    return result;
  };

  const baseDocument = {
    schemaVersion: 1 as const,
    project: {
      title: input.project.titulo,
      subtitle: input.project.subtitulo,
      abstract: input.project.resumo,
      keywords: input.project.palavrasChave,
      institution: input.project.instituicao,
      course: input.project.curso,
      program: input.project.programa,
      campus: input.project.campus,
      city: input.project.cidade,
      state: input.project.estado,
      country: input.project.pais,
      completionYear: input.project.anoConclusao,
    },
    model: {
      id: input.project.versaoModeloId,
      name: input.project.versaoModelo.modeloInstitucional.nome,
      version: input.project.versaoModelo.numeroVersao,
      formatting: composed.formatting,
    },
    workflow: { state: input.workflowState },
    authors: input.project.autores.map((author) => ({
      name: author.nome,
      email: author.email,
      registration: author.matricula,
      course: author.curso,
      institution: author.instituicao,
    })),
    members: input.project.membros.map((member) => ({
      name: member.usuario.nome,
      role: member.papel,
    })),
    sections,
    automaticElements: composed.automaticElements,
    files: fileMetadata,
    readiness,
    statistics: {
      sections: countSections(sections),
      blocks: countBlocks(sections),
      characters: countCharacters(sections),
      attachments: collectAttachmentIds(sections).size,
    },
  };
  return {
    ...baseDocument,
    digest: createHash("sha256")
      .update(canonicalJson(baseDocument))
      .digest("hex"),
  };
}

function findReadinessSection(
  sections: ReturnType<typeof evaluateSubmissionReadiness>["secoes"],
  key: string,
): ReturnType<typeof evaluateSubmissionReadiness>["secoes"][number] | undefined {
  for (const section of sections) {
    if (section.chave === key) return section;
    const nested = findReadinessSection(section.subsecoes, key);
    if (nested) return nested;
  }
  return undefined;
}

export async function assembleTccDocument(
  userId: string,
  projectId: string,
  mode: ExportMode = "draft",
): Promise<TccConsolidatedDocument> {
  return prisma.$transaction(async (tx) => {
    await assertTccProjectAccess(tx, projectId, userId, "EXPORT");
    const project = await tx.projetoTcc.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        versaoModeloId: true,
        snapshotModeloJson: true,
        titulo: true,
        subtitulo: true,
        resumo: true,
        palavrasChave: true,
        instituicao: true,
        curso: true,
        programa: true,
        campus: true,
        cidade: true,
        estado: true,
        pais: true,
        anoConclusao: true,
        versaoModelo: {
          select: {
            numeroVersao: true,
            modeloInstitucional: { select: { nome: true } },
          },
        },
        autores: {
          select: {
            nome: true,
            email: true,
            matricula: true,
            curso: true,
            instituicao: true,
          },
          orderBy: { ordem: "asc" },
        },
        membros: {
          where: { ativo: true },
          select: {
            papel: true,
            usuario: { select: { nome: true } },
          },
          orderBy: [{ papel: "asc" }, { id: "asc" }],
        },
      },
    });
    if (!project) throw new TccApiError(404, "Projeto não encontrado.");
    const [sections, files] = await Promise.all([
      tx.secaoTcc.findMany({
        where: { projetoId: projectId },
        orderBy: [{ secaoPaiId: "asc" }, { ordem: "asc" }, { id: "asc" }],
        include: {
          comentarios: {
            select: { id: true, conteudo: true, resolvido: true },
            orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
          },
        },
      }),
      tx.arquivoTcc.findMany({
        where: { projetoId: projectId },
        select: {
          id: true,
          nomeOriginal: true,
          mimeType: true,
          tamanhoBytes: true,
          categoria: true,
          secaoId: true,
          criadoEm: true,
        },
        orderBy: [{ id: "asc" }],
      }),
    ]);
    const workflowState = await getWorkflowState(
      tx,
      sections.map((section) => section.id),
    );
    return buildTccConsolidatedDocument(
      { project, sections, files, workflowState },
      mode,
    );
  });
}
