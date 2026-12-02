import { describe, expect, it } from "vitest";
import {
  institutionalModelDefinitionSchema,
  type InstitutionalModelDefinition,
} from "./model-definition.schema";
import {
  evaluateSubmissionReadiness,
  type SubmissionReadinessInput,
} from "./submission-rules";

function createSnapshot(
  sections: InstitutionalModelDefinition["sections"],
): InstitutionalModelDefinition {
  return institutionalModelDefinitionSchema.parse({
    schemaVersion: 1,
    modelId: "modelo-configuravel",
    name: "Modelo configurável",
    version: 1,
    status: "PUBLICADA",
    formatting: {
      page: { size: "custom", orientation: "portrait" },
      marginsMm: { top: 10, right: 10, bottom: 10, left: 10 },
      typography: {
        fontFamily: "Sans",
        bodySizePt: 11,
        lineHeight: 1.4,
        sizes: {},
      },
      alignment: "left",
      spacing: {},
      numbering: { enabled: false, style: "none", startAt: 1 },
      pagination: {
        enabled: false,
        position: "bottom",
        includeFirstPage: false,
      },
      styles: {},
    },
    sections,
    automaticElements: [],
  });
}

function createInput(
  snapshot: InstitutionalModelDefinition,
  overrides: Partial<SubmissionReadinessInput> = {},
): SubmissionReadinessInput {
  return {
    snapshot,
    project: {
      titulo: "Projeto teste",
      subtitulo: null,
      instituicao: null,
      programa: null,
      cidade: null,
      anoConclusao: null,
    },
    authors: [],
    sections: [],
    validFileIds: new Set(),
    ...overrides,
  };
}

function createSection(overrides: Record<string, unknown> = {}) {
  return {
    id: "secao-1",
    projetoId: "projeto-1",
    secaoPaiId: null,
    ordem: 1,
    titulo: "Conteúdo",
    categoria: "conteudo",
    status: "CONCLUIDA" as const,
    concluida: true,
    conteudoJson: {
      schemaVersion: 1,
      documentId: "documento-1",
      blocks: [],
    },
    comentarios: [],
    ...overrides,
  };
}

describe("regras declarativas de prontidão da submissão", () => {
  it("aponta seções obrigatórias faltantes no snapshot", () => {
    const snapshot = createSnapshot([
      {
        key: "conteudo",
        title: "Conteúdo",
        category: "conteudo",
        mode: "manual",
        required: true,
        numbered: true,
        order: 1,
        subsections: [],
      },
    ]);

    const result = evaluateSubmissionReadiness(createInput(snapshot));

    expect(result.apto).toBe(false);
    expect(result.pendencias.map(({ codigo }) => codigo)).toContain(
      "SECAO_AUSENTE",
    );
  });

  it("aplica seções condicionais conforme os dados do projeto", () => {
    const snapshot = createSnapshot([
      {
        key: "anexo",
        title: "Anexo",
        category: "anexo",
        mode: "manual",
        required: true,
        when: { op: "exists", path: "project.subtitle" },
        numbered: false,
        order: 1,
        subsections: [],
      },
    ]);

    const result = evaluateSubmissionReadiness(createInput(snapshot));

    expect(result.apto).toBe(true);
    expect(result.secoes[0]).toMatchObject({
      aplicavel: false,
      completa: true,
    });
  });

  it("não exige subseções de uma seção-pai não aplicável", () => {
    const snapshot = createSnapshot([
      {
        key: "secao-condicional",
        title: "Seção condicional",
        category: "texto",
        mode: "manual",
        required: true,
        when: { op: "exists", path: "project.subtitle" },
        numbered: true,
        order: 1,
        subsections: [
          {
            key: "subsecao-obrigatoria",
            title: "Subseção obrigatória",
            category: "texto",
            mode: "manual",
            required: true,
            numbered: true,
            order: 1,
            subsections: [],
          },
        ],
      },
    ]);

    const result = evaluateSubmissionReadiness(createInput(snapshot));

    expect(result.apto).toBe(true);
    expect(result.pendencias).toEqual([]);
    expect(result.secoes[0].subsecoes[0].aplicavel).toBe(false);
  });

  it("considera apto o projeto que cumpre os critérios configurados", () => {
    const snapshot = createSnapshot([
      {
        key: "conteudo",
        title: "Conteúdo",
        category: "conteudo",
        mode: "manual",
        required: true,
        numbered: true,
        order: 1,
        completion: {
          minimumTextCharacters: 5,
          minimumFileReferences: 1,
        },
        subsections: [],
      },
    ]);
    const section = createSection({
      conteudoJson: {
        schemaVersion: 1,
        documentId: "documento-1",
        blocks: [
          {
            type: "paragraph",
            blockId: "00000000-0000-4000-8000-000000000001",
            content: [
              {
                type: "text",
                blockId: "00000000-0000-4000-8000-000000000002",
                text: "Texto suficiente",
              },
            ],
          },
          {
            type: "fileRef",
            blockId: "00000000-0000-4000-8000-000000000003",
            fileId: "arquivo-valido",
          },
        ],
      },
    });

    const result = evaluateSubmissionReadiness(
      createInput(snapshot, {
        sections: [section],
        validFileIds: new Set(["arquivo-valido"]),
      }),
    );

    expect(result.apto).toBe(true);
    expect(result.secoes[0].criterios).toEqual({
      secaoConcluida: true,
      conteudoValido: true,
      caracteresMinimosAtendidos: true,
      referenciasMinimasAtendidas: true,
      referenciasValidas: true,
    });
  });

  it("bloqueia comentários não resolvidos e referências de arquivo inválidas", () => {
    const snapshot = createSnapshot([
      {
        key: "conteudo",
        title: "Conteúdo",
        category: "conteudo",
        mode: "manual",
        required: true,
        numbered: true,
        order: 1,
        subsections: [],
      },
    ]);
    const section = createSection({
      conteudoJson: {
        schemaVersion: 1,
        documentId: "documento-1",
        blocks: [
          {
            type: "fileRef",
            blockId: "00000000-0000-4000-8000-000000000003",
            fileId: "arquivo-de-outro-projeto",
          },
        ],
      },
      comentarios: [
        { id: "comentario-1", conteudo: "Revisar", resolvido: false },
      ],
    });

    const result = evaluateSubmissionReadiness(
      createInput(snapshot, { sections: [section] }),
    );

    expect(result.apto).toBe(false);
    expect(result.pendencias.map(({ codigo }) => codigo)).toEqual(
      expect.arrayContaining(["ARQUIVO_INVALIDO", "COMENTARIO_PENDENTE"]),
    );
  });
});
