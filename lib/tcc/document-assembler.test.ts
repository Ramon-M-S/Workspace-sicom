import { describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => {
  const tx = {
    membroProjetoTcc: { findFirst: vi.fn() },
  };
  return {
    tx,
    prisma: {
      $transaction: vi.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    },
  };
});

vi.mock("../prisma", () => ({ prisma: prismaMock.prisma }));

import {
  assembleTccDocument,
  buildTccConsolidatedDocument,
  type TccDocumentAssemblyInput,
} from "./document-assembler";
import { TccProjectAccessError } from "./authorization";

const formatting = {
  page: { size: "custom", orientation: "portrait" as const, widthMm: 210, heightMm: 297 },
  marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
  typography: {
    fontFamily: "Sans",
    bodySizePt: 11,
    lineHeight: 1.4,
    sizes: {},
  },
  alignment: "left" as const,
  spacing: {},
  numbering: { enabled: false, style: "none" as const, startAt: 1 },
  pagination: {
    enabled: false,
    position: "bottom" as const,
    includeFirstPage: false,
  },
  styles: {},
};

function createAssemblyInput(
  overrides: Partial<TccDocumentAssemblyInput> = {},
): TccDocumentAssemblyInput {
  const snapshot = {
    schemaVersion: 1 as const,
    modelId: "modelo",
    name: "Modelo institucional",
    version: 3,
    status: "PUBLICADA" as const,
    formatting,
    sections: [
      {
        key: "secaoA",
        title: "Seção A",
        category: "texto",
        mode: "manual" as const,
        required: true,
        numbered: true,
        order: 2,
        subsections: [
          {
            key: "subsecao",
            title: "Subseção",
            category: "texto",
            mode: "manual" as const,
            required: true,
            numbered: true,
            order: 1,
            subsections: [],
          },
        ],
      },
      {
        key: "secaoB",
        title: "Seção B",
        category: "texto",
        mode: "manual" as const,
        required: false,
        when: { op: "exists" as const, path: "project.subtitle" },
        numbered: true,
        order: 1,
        subsections: [],
      },
    ],
    automaticElements: [],
  };
  const emptyDocument = (id: string) => ({
    schemaVersion: 1,
    documentId: `documento-${id}`,
    blocks: [],
  });
  return {
    project: {
      id: "projeto-1",
      versaoModeloId: "versao-1",
      snapshotModeloJson: snapshot,
      titulo: "Projeto <teste>",
      subtitulo: null,
      resumo: null,
      palavrasChave: [],
      instituicao: null,
      curso: null,
      programa: null,
      campus: null,
      cidade: null,
      estado: null,
      pais: null,
      anoConclusao: null,
      versaoModelo: {
        numeroVersao: 3,
        modeloInstitucional: { nome: "Modelo institucional" },
      },
      autores: [],
      membros: [{ papel: "PROPRIETARIO", usuario: { nome: "Autora" } }],
    },
    sections: [
      {
        id: "secao-b",
        projetoId: "projeto-1",
        secaoPaiId: null,
        ordem: 1,
        titulo: "Seção B",
        categoria: "texto",
        status: "CONCLUIDA",
        concluida: true,
        conteudoJson: {
          ...emptyDocument("b"),
          blocks: [
            {
              type: "paragraph",
              blockId: "00000000-0000-4000-8000-000000000001",
              content: [
                {
                  type: "text",
                  blockId: "00000000-0000-4000-8000-000000000002",
                  text: "Conteúdo B",
                },
              ],
            },
          ],
        },
        comentarios: [],
      },
      {
        id: "secao-a",
        projetoId: "projeto-1",
        secaoPaiId: null,
        ordem: 2,
        titulo: "Seção A",
        categoria: "texto",
        status: "CONCLUIDA",
        concluida: true,
        conteudoJson: {
          ...emptyDocument("a"),
          blocks: [
            {
              type: "paragraph",
              blockId: "00000000-0000-4000-8000-000000000003",
              content: [
                {
                  type: "text",
                  blockId: "00000000-0000-4000-8000-000000000004",
                  text: "Conteúdo <A>",
                },
              ],
            },
          ],
        },
        comentarios: [],
      },
      {
        id: "subsecao-a",
        projetoId: "projeto-1",
        secaoPaiId: "secao-a",
        ordem: 1,
        titulo: "Subseção",
        categoria: "texto",
        status: "CONCLUIDA",
        concluida: true,
        conteudoJson: emptyDocument("sub"),
        comentarios: [],
      },
    ],
    files: [],
    workflowState: "APROVADO",
    ...overrides,
  };
}

describe("consolidação do documento TCC", () => {
  it("ordena as seções pelo snapshot, preserva a hierarquia e aplica condições", () => {
    const input = createAssemblyInput();
    input.project.subtitulo = "Ativa a seção B";
    const document = buildTccConsolidatedDocument(input);

    expect(document.sections.map(({ key }) => key)).toEqual(["secaoB", "secaoA"]);
    expect(document.sections[0].applicable).toBe(true);
    expect(document.sections[1].children.map(({ key }) => key)).toEqual([
      "subsecao",
    ]);
    expect(document.statistics.sections).toBe(3);
    expect(document.sections[1].plainText).toBe("Conteúdo <A>");
  });

  it("omite uma seção cuja condição do snapshot não se aplica", () => {
    const document = buildTccConsolidatedDocument(createAssemblyInput());

    expect(document.sections.map(({ key }) => key)).toEqual(["secaoA"]);
  });

  it("renumera as seções aplicáveis conforme a numeração do snapshot", () => {
    const input = createAssemblyInput();
    const snapshot = input.project.snapshotModeloJson as {
      formatting: { numbering: { enabled: boolean; style: string; startAt: number } };
    };
    snapshot.formatting.numbering = {
      enabled: true,
      style: "decimal",
      startAt: 1,
    };

    const document = buildTccConsolidatedDocument(input);

    expect(document.sections.map(({ numberLabel }) => numberLabel)).toEqual([
      "1",
    ]);
  });

  it("produz digest SHA-256 determinístico e não inclui chave de storage", () => {
    const input = createAssemblyInput();
    const first = buildTccConsolidatedDocument(input);
    const second = buildTccConsolidatedDocument(input);

    expect(first.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(first.digest).toBe(second.digest);
    expect(JSON.stringify(first)).not.toContain("chaveStorage");
  });

  it("bloqueia o modo oficial quando o projeto ainda não foi aprovado", () => {
    expect(() =>
      buildTccConsolidatedDocument(
        createAssemblyInput({ workflowState: "EM_REVISAO" }),
        "official",
      ),
    ).toThrowError(/exige que o projeto esteja aprovado/);
  });

  it("bloqueia a exportação oficial quando permanecem comentários pendentes", () => {
    const input = createAssemblyInput();
    input.sections[1].comentarios = [
      { id: "comentario", conteudo: "Revisar este trecho.", resolvido: false },
    ];

    expect(() => buildTccConsolidatedDocument(input, "official")).toThrowError(
      /pendências de prontidão/,
    );
  });

  it("permite exportação oficial quando aprovado e apto", () => {
    const document = buildTccConsolidatedDocument(
      createAssemblyInput({
        project: {
          ...createAssemblyInput().project,
          subtitulo: "Subtítulo que ativa a seção B",
        },
      }),
      "official",
    );

    expect(document.workflow.state).toBe("APROVADO");
    expect(document.readiness.apto).toBe(true);
    expect(document.sections[0].applicable).toBe(true);
  });

  it("não carrega dados de projeto sem vínculo ativo", async () => {
    prismaMock.tx.membroProjetoTcc.findFirst.mockResolvedValue(null);

    await expect(assembleTccDocument("terceiro", "projeto-alheio")).rejects
      .toBeInstanceOf(TccProjectAccessError);
    expect(prismaMock.tx.membroProjetoTcc.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projetoId: "projeto-alheio",
          usuarioId: "terceiro",
          ativo: true,
        },
      }),
    );
  });
});
