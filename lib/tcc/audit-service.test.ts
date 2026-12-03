import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  membroProjetoTcc: { findFirst: vi.fn() },
  projetoTcc: { findUnique: vi.fn() },
  secaoTcc: { findMany: vi.fn() },
  versaoSecaoTcc: { findMany: vi.fn(), groupBy: vi.fn() },
  comentarioSecaoTcc: { findMany: vi.fn() },
  arquivoTcc: { findMany: vi.fn() },
}));

vi.mock("../prisma", () => ({ prisma: db }));

import { tccProjectActivityQuerySchema } from "./api-schemas";
import { getTccProjectActivity } from "./audit-service";

const time = (value: string) => new Date(`2026-01-01T00:00:${value}.000Z`);

function configureDb() {
  db.membroProjetoTcc.findFirst.mockResolvedValue({
    papel: "PROPRIETARIO",
    ativo: true,
  });
  db.projetoTcc.findUnique.mockResolvedValue({
    id: "project-a",
    criadoEm: time("01"),
    atualizadoEm: time("01"),
  });
  db.secaoTcc.findMany.mockResolvedValue([
    {
      id: "section-a",
      titulo: "Introdução",
      criadoEm: time("02"),
      atualizadoEm: time("02"),
    },
  ]);
  db.versaoSecaoTcc.findMany.mockResolvedValue([]);
  db.versaoSecaoTcc.groupBy.mockResolvedValue([]);
  db.comentarioSecaoTcc.findMany.mockResolvedValue([]);
  db.arquivoTcc.findMany.mockResolvedValue([]);
}

function filters(values: Record<string, string> = {}) {
  return tccProjectActivityQuerySchema.parse(values);
}

describe("histórico e trilha de auditoria de projetos TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureDb();
  });

  it("ordena determinísticamente por data decrescente e ID crescente em empates", async () => {
    db.comentarioSecaoTcc.findMany.mockResolvedValue([
      {
        id: "comment-a",
        secaoId: "section-a",
        criadoEm: time("02"),
        atualizadoEm: time("02"),
        secao: { id: "section-a", titulo: "Introdução" },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
      },
    ]);

    const first = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters(),
    );
    const second = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters(),
    );

    expect(first.items).toEqual(second.items);
    expect(first.items.map((item) => item.id)).toEqual([
      "comment:created:comment-a",
      "section:created:section-a",
      "project:created:project-a",
    ]);
  });

  it("filtra por autor e seção e pagina antes de devolver os metadados", async () => {
    db.versaoSecaoTcc.findMany.mockResolvedValue([
      {
        id: "version-a",
        secaoId: "section-a",
        numeroVersao: 2,
        origem: "EDICAO",
        resumo: null,
        criadoEm: time("04"),
        secao: { id: "section-a", titulo: "Introdução" },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
      },
      {
        id: "version-b",
        secaoId: "section-b",
        numeroVersao: 1,
        origem: "EDICAO",
        resumo: null,
        criadoEm: time("05"),
        secao: { id: "section-b", titulo: "Método" },
        autorUsuarioId: "user-b",
        autorUsuario: { id: "user-b", nome: "Bia" },
      },
      {
        id: "version-z",
        secaoId: "section-a",
        numeroVersao: 3,
        origem: "EDICAO",
        resumo: null,
        criadoEm: time("04"),
        secao: { id: "section-a", titulo: "Introdução" },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
      },
    ]);

    const firstPage = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters({
        authorId: "user-a",
        sectionId: "section-a",
        page: "1",
        pageSize: "1",
      }),
    );
    const secondPage = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters({
        authorId: "user-a",
        sectionId: "section-a",
        page: "2",
        pageSize: "1",
      }),
    );

    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.items[0]).toMatchObject({
      id: "version:version-a",
      type: "VERSAO_SECAO_CRIADA",
    });
    expect(firstPage.pagination).toEqual({
      page: 1,
      pageSize: 1,
      total: 2,
      totalPages: 2,
      windowLimitPerSource: 500,
      truncated: false,
      totalIsExact: true,
    });
    expect(secondPage.items.map((item) => item.id)).toEqual([
      "version:version-z",
    ]);
    expect(secondPage.pagination).toEqual({
      page: 2,
      pageSize: 1,
      total: 2,
      totalPages: 2,
      windowLimitPerSource: 500,
      truncated: false,
      totalIsExact: true,
    });
    expect(firstPage.filters).toEqual({
      type: null,
      authorId: "user-a",
      sectionId: "section-a",
    });
    expect(db.versaoSecaoTcc.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          secao: { projetoId: "project-a" },
          autorUsuarioId: "user-a",
          secaoId: "section-a",
          origem: expect.objectContaining({ notIn: expect.any(Array) }),
        }),
        take: 501,
      }),
    );
    expect(db.versaoSecaoTcc.findMany.mock.calls[1][0]).toMatchObject({
      where: expect.objectContaining({
        secao: { projetoId: "project-a" },
        autorUsuarioId: "user-a",
        secaoId: "section-a",
        origem: expect.objectContaining({ in: expect.any(Array) }),
      }),
      take: 501,
    });
    expect(db.comentarioSecaoTcc.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          secao: { projetoId: "project-a" },
          autorUsuarioId: "user-a",
          secaoId: "section-a",
        },
      }),
    );
    expect(db.arquivoTcc.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projetoId: "project-a",
          enviadoPorId: "user-a",
          secaoId: "section-a",
        },
      }),
    );
    expect(db.arquivoTcc.findMany.mock.calls[0][0].select).not.toHaveProperty(
      "chaveStorage",
    );
    expect(db.secaoTcc.findMany).not.toHaveBeenCalled();
  });

  it("limita consultas amplas e marca a janela quando há mais registros", async () => {
    const recordsCount = 501;
    const timestamp = (seconds: number) =>
      new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));
    db.secaoTcc.findMany.mockResolvedValue(
      Array.from({ length: recordsCount }, (_, index) => ({
        id: `section-${index}`,
        titulo: `Seção ${index}`,
        criadoEm: timestamp(index),
        atualizadoEm: timestamp(index),
      })),
    );
    db.versaoSecaoTcc.findMany
      .mockResolvedValueOnce(
        Array.from({ length: recordsCount }, (_, index) => ({
          id: `version-${index}`,
          secaoId: `section-${index}`,
          numeroVersao: 1,
          origem: "EDICAO",
          resumo: null,
          criadoEm: timestamp(index),
          secao: { id: `section-${index}`, titulo: `Seção ${index}` },
          autorUsuarioId: "user-a",
          autorUsuario: { id: "user-a", nome: "Ana" },
        })),
      )
      .mockResolvedValueOnce([]);
    db.comentarioSecaoTcc.findMany.mockResolvedValue(
      Array.from({ length: recordsCount }, (_, index) => ({
        id: `comment-${index}`,
        secaoId: `section-${index}`,
        criadoEm: timestamp(index),
        atualizadoEm: timestamp(index),
        secao: { id: `section-${index}`, titulo: `Seção ${index}` },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
      })),
    );
    db.arquivoTcc.findMany.mockResolvedValue(
      Array.from({ length: recordsCount }, (_, index) => ({
        id: `file-${index}`,
        secaoId: `section-${index}`,
        categoria: "REFERENCIA",
        criadoEm: timestamp(index),
        secao: { id: `section-${index}`, titulo: `Seção ${index}` },
        enviadoPorId: "user-a",
        enviadoPor: { id: "user-a", nome: "Ana" },
      })),
    );

    const result = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters(),
    );

    expect(db.secaoTcc.findMany.mock.calls[0][0].take).toBe(501);
    expect(db.versaoSecaoTcc.findMany.mock.calls.map(([args]) => args.take)).toEqual([
      501,
      501,
    ]);
    expect(db.comentarioSecaoTcc.findMany.mock.calls[0][0].take).toBe(501);
    expect(db.arquivoTcc.findMany.mock.calls[0][0].take).toBe(501);
    expect(result.pagination).toMatchObject({
      total: 2_001,
      totalPages: 101,
      windowLimitPerSource: 500,
      truncated: true,
      totalIsExact: false,
    });
  });

  it("preserva o grupo completo de transição por UUID ao filtrar seção", async () => {
    const eventId = "123e4567-e89b-12d3-a456-426614174000";
    const transitionVersions = [
      {
        id: "milestone-a",
        secaoId: "section-a",
        numeroVersao: 3,
        origem: "MARCO_SUBMISSAO_REVISAO",
        resumo: `workflow:${eventId}`,
        criadoEm: time("03"),
        secao: { id: "section-a", titulo: "Introdução" },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
      },
      {
        id: "milestone-b",
        secaoId: "section-b",
        numeroVersao: 1,
        origem: "MARCO_SUBMISSAO_REVISAO",
        resumo: `workflow:${eventId}`,
        criadoEm: time("04"),
        secao: { id: "section-b", titulo: "Método" },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
      },
    ];
    db.versaoSecaoTcc.findMany
      .mockResolvedValueOnce([transitionVersions[0]])
      .mockResolvedValueOnce(transitionVersions);
    db.versaoSecaoTcc.groupBy.mockResolvedValueOnce([
      {
        resumo: `workflow:${eventId}`,
        origem: "MARCO_SUBMISSAO_REVISAO",
        _count: { _all: 2 },
        _min: { criadoEm: time("03"), id: "milestone-a" },
      },
    ]);

    const result = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters({ type: "TRANSICAO_WORKFLOW", sectionId: "section-a" }),
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].sections).toHaveLength(2);
    expect(result.items[0].summary).toBe("Projeto submetido para revisão");
    expect(result.pagination.truncated).toBe(false);
    expect(db.versaoSecaoTcc.findMany.mock.calls[0][0].where).toMatchObject({
      secaoId: "section-a",
    });
    expect(db.versaoSecaoTcc.findMany.mock.calls[1][0].where).not.toHaveProperty(
      "secaoId",
    );
    expect(db.versaoSecaoTcc.findMany.mock.calls[1][0].take).toBe(500);
  });

  it("omite uma transição cujo grupo completo excede o limite da janela", async () => {
    const eventId = "123e4567-e89b-12d3-a456-426614174000";
    db.versaoSecaoTcc.findMany.mockResolvedValueOnce([
      {
        id: "milestone-a",
        origem: "MARCO_SUBMISSAO_REVISAO",
        resumo: `workflow:${eventId}`,
        criadoEm: time("03"),
      },
    ]);
    db.versaoSecaoTcc.groupBy.mockResolvedValueOnce([
      {
        resumo: `workflow:${eventId}`,
        origem: "MARCO_SUBMISSAO_REVISAO",
        _count: { _all: 501 },
        _min: { criadoEm: time("03"), id: "milestone-a" },
      },
    ]);

    const result = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters({ type: "TRANSICAO_WORKFLOW", sectionId: "section-a" }),
    );

    expect(result.items).toEqual([]);
    expect(result.pagination).toMatchObject({
      truncated: true,
      totalIsExact: false,
    });
    expect(db.versaoSecaoTcc.findMany).toHaveBeenCalledTimes(1);
  });

  it("não expõe storage, nomes de arquivos ou conteúdo de comentários", async () => {
    db.arquivoTcc.findMany.mockResolvedValue([
      {
        id: "file-a",
        secaoId: null,
        categoria: "REFERENCIA",
        criadoEm: time("05"),
        secao: null,
        enviadoPorId: "user-a",
        enviadoPor: { id: "user-a", nome: "Ana" },
        nomeOriginal: "confidencial.pdf",
        chaveStorage: "/private/storage/file-a",
      },
    ]);
    db.comentarioSecaoTcc.findMany.mockResolvedValue([
      {
        id: "comment-a",
        secaoId: "section-a",
        criadoEm: time("06"),
        atualizadoEm: time("06"),
        secao: { id: "section-a", titulo: "Introdução" },
        autorUsuarioId: "user-a",
        autorUsuario: { id: "user-a", nome: "Ana" },
        conteudo: "texto confidencial",
      },
    ]);

    const result = await getTccProjectActivity(
      "user-a",
      "project-a",
      filters(),
    );
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain("chaveStorage");
    expect(serialized).not.toContain("/private/storage");
    expect(serialized).not.toContain("confidencial.pdf");
    expect(serialized).not.toContain("texto confidencial");
    expect(db.arquivoTcc.findMany.mock.calls[0][0].select).not.toHaveProperty(
      "chaveStorage",
    );
    expect(db.arquivoTcc.findMany.mock.calls[0][0].select).not.toHaveProperty(
      "nomeOriginal",
    );
    expect(db.comentarioSecaoTcc.findMany.mock.calls[0][0].select).not.toHaveProperty(
      "conteudo",
    );
  });

  it("não consulta fontes sem eventos compatíveis com o tipo solicitado", async () => {
    await getTccProjectActivity(
      "user-a",
      "project-a",
      filters({ type: "PROJETO_CRIADO" }),
    );

    expect(db.secaoTcc.findMany).not.toHaveBeenCalled();
    expect(db.versaoSecaoTcc.findMany).not.toHaveBeenCalled();
    expect(db.versaoSecaoTcc.groupBy).not.toHaveBeenCalled();
    expect(db.comentarioSecaoTcc.findMany).not.toHaveBeenCalled();
    expect(db.arquivoTcc.findMany).not.toHaveBeenCalled();
  });
});
