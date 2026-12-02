import { describe, expect, it } from "vitest";
import { isValidDocx } from "./docx-validation";
import {
  buildTccConsolidatedDocument,
  type TccDocumentAssemblyInput,
} from "./document-assembler";
import { escapeXml, exportTccDocument } from "./document-exporter";

const input: TccDocumentAssemblyInput = {
  project: {
    id: "projeto",
    versaoModeloId: "versao",
    snapshotModeloJson: {
      schemaVersion: 1,
      modelId: "modelo",
      name: "Modelo",
      version: 1,
      status: "PUBLICADA",
      formatting: {
        page: {
          size: "custom",
          orientation: "portrait",
          widthMm: 210,
          heightMm: 297,
        },
        marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
        typography: {
          fontFamily: "Sans",
          bodySizePt: 11,
          lineHeight: 1.4,
          sizes: {},
        },
        alignment: "left",
        spacing: {},
        numbering: { enabled: true, style: "decimal", startAt: 1 },
        pagination: {
          enabled: false,
          position: "bottom",
          includeFirstPage: false,
        },
        styles: {},
      },
      sections: [
        {
          key: "introducao",
          title: "Introdução",
          category: "texto",
          mode: "manual",
          required: true,
          numbered: true,
          order: 1,
          subsections: [],
        },
      ],
      automaticElements: [],
    },
    titulo: "Projeto & <TCC>",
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
      numeroVersao: 1,
      modeloInstitucional: { nome: "Modelo" },
    },
    autores: [],
    membros: [],
  },
  sections: [
    {
      id: "secao",
      projetoId: "projeto",
      secaoPaiId: null,
      ordem: 1,
      titulo: "Introdução",
      categoria: "texto",
      status: "CONCLUIDA",
      concluida: true,
      conteudoJson: {
        schemaVersion: 1,
        documentId: "documento",
        blocks: [
          {
            type: "paragraph",
            blockId: "00000000-0000-4000-8000-000000000001",
            content: [
              {
                type: "text",
                blockId: "00000000-0000-4000-8000-000000000002",
                text: "Texto <seguro> & consistente",
              },
            ],
          },
        ],
      },
      comentarios: [],
    },
  ],
  files: [],
  workflowState: "APROVADO",
};

const document = buildTccConsolidatedDocument(input, "official");

describe("exportação do documento TCC", () => {
  it("escapa caracteres reservados em XML e remove caracteres inválidos", () => {
    expect(escapeXml(`A & B <C> "D" 'E' 😀\u0001`)).toBe(
      "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos; 😀",
    );
  });

  it("exporta JSON estruturado sem caminhos físicos", () => {
    const exported = exportTccDocument(document, "json");
    const parsed = JSON.parse(exported.body.toString("utf8"));

    expect(exported.contentType).toBe("application/json; charset=utf-8");
    expect(parsed.sections[0].plainText).toBe("Texto <seguro> & consistente");
    expect(exported.body.toString("utf8")).not.toContain("chaveStorage");
  });

  it("exporta Markdown hierárquico e metadados consolidados", () => {
    const exported = exportTccDocument(document, "md");
    const markdown = exported.body.toString("utf8");

    expect(exported.contentType).toBe("text/markdown; charset=utf-8");
    expect(markdown).toContain("# Projeto & <TCC>");
    expect(markdown).toContain("## 1. Introdução");
    expect(markdown).toContain("Digest SHA-256:");
  });

  it("gera DOCX OOXML válido com conteúdo escapado", () => {
    const exported = exportTccDocument(document, "docx");

    expect(exported.contentType).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(isValidDocx(exported.body)).toBe(true);
  });
});
