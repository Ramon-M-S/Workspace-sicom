import { describe, expect, it } from "vitest";
import {
  EscopoComentarioSecaoTcc,
  StatusSecaoTcc,
} from "../generated/prisma/enums";
import {
  createProjectInputSchema,
  createSectionCommentInputSchema,
  updateSectionInputSchema,
  updateSectionCommentInputSchema,
  uploadTccFileInputSchema,
  replaceMembersInputSchema,
  updateDraftVersionSchema,
} from "./api-schemas";

const editorContent = {
  schemaVersion: 1,
  documentId: "document-a",
  blocks: [],
};

describe("validação de entradas da API TCC", () => {
  it("rejeita campos extra e estruturas com acessores em payloads de projeto", () => {
    const getterPayload = Object.defineProperty(
      { versaoModeloId: "version-a", titulo: "Projeto" },
      "autores",
      {
        enumerable: true,
        get() {
          throw new Error("getter não deve executar");
        },
      },
    );

    expect(createProjectInputSchema.safeParse(getterPayload).success).toBe(false);
    expect(
      createProjectInputSchema.safeParse({
        versaoModeloId: "version-a",
        titulo: "Projeto",
        snapshotModeloJson: {},
      }).success,
    ).toBe(false);
  });

  it("barra chaves perigosas antes de encaminhar alterações de versão", () => {
    const unsafe = JSON.parse(
      '{"changes":{"__proto__":{"polluted":true}}}',
    ) as unknown;
    expect(updateDraftVersionSchema.safeParse(unsafe).success).toBe(false);
  });

  it("exige ao menos um proprietário e impede membros duplicados", () => {
    expect(
      replaceMembersInputSchema.safeParse({
        membros: [{ usuarioId: "user-a", papel: "REVISOR" }],
      }).success,
    ).toBe(false);
    expect(
      replaceMembersInputSchema.safeParse({
        membros: [
          { usuarioId: "owner", papel: "PROPRIETARIO" },
          { usuarioId: "owner", papel: "REVISOR" },
        ],
      }).success,
    ).toBe(false);
  });

  it("exige revisão e rejeita propriedades extras na atualização de seção", () => {
    expect(
      updateSectionInputSchema.safeParse({
        status: StatusSecaoTcc.EM_ANDAMENTO,
      }).success,
    ).toBe(false);
    expect(
      updateSectionInputSchema.safeParse({
        revisaoEsperada: 2,
        conteudoJson: editorContent,
        projetoId: "other-project",
      }).success,
    ).toBe(false);
    expect(
      updateSectionInputSchema.safeParse({
        revisaoEsperada: 2,
        conteudoJson: editorContent,
      }).success,
    ).toBe(true);
  });

  it("valida o escopo e a âncora persistente dos comentários", () => {
    expect(
      createSectionCommentInputSchema.safeParse({
        escopo: EscopoComentarioSecaoTcc.GERAL,
        conteudo: "Comentário geral",
        blockId: "block-a",
      }).success,
    ).toBe(false);
    expect(
      createSectionCommentInputSchema.safeParse({
        escopo: EscopoComentarioSecaoTcc.TRECHO,
        conteudo: "Comentário de trecho",
      }).success,
    ).toBe(false);
    expect(
      createSectionCommentInputSchema.safeParse({
        escopo: EscopoComentarioSecaoTcc.TRECHO,
        blockId: "block-a",
        trechoCitado: "texto",
        offsetInicio: 10,
        offsetFim: 5,
        conteudo: "Comentário de trecho",
      }).success,
    ).toBe(false);
  });

  it("rejeita JSON perigoso e upload fora dos limites permitidos", () => {
    expect(
      updateSectionCommentInputSchema.safeParse(
        JSON.parse('{"conteudo":"ok","__proto__":{"polluted":true}}'),
      ).success,
    ).toBe(false);
    expect(
      uploadTccFileInputSchema.safeParse({
        categoria: "IMAGEM_CONTEUDO",
        nomeOriginal: "imagem.png",
        mimeType: "image/png",
        tamanhoBytes: 100,
      }).success,
    ).toBe(true);
    expect(
      uploadTccFileInputSchema.safeParse({
        categoria: "IMAGEM_CONTEUDO",
        nomeOriginal: "arquivo",
        mimeType: "application/x-executable",
        tamanhoBytes: 100,
      }).success,
    ).toBe(false);
  });
});
