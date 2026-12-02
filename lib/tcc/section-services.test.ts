import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  type TestRecord = {
    id?: string;
    projetoId?: string;
    revisaoAtual?: number;
    secaoId?: string;
    numeroVersao?: number;
    [key: string]: unknown;
  };
  const state: {
    section: TestRecord | null;
    membership: Record<string, unknown> | null;
    versions: TestRecord[];
    comments: TestRecord[];
    files: TestRecord[];
    storedFiles: Map<string, Uint8Array>;
    failNextVersionCreate: boolean;
    simulateWorkflowTransition: "SUBMISSION" | "APPROVAL" | null;
    nextId: number;
  } = {
    section: null,
    membership: null,
    versions: [],
    comments: [],
    files: [],
    storedFiles: new Map(),
    failNextVersionCreate: false,
    simulateWorkflowTransition: null,
    nextId: 0,
  };

  let concurrentSectionCommit: TestRecord | null = null;
  let concurrentVersionCommits: TestRecord[] = [];
  const prisma: Record<string, unknown> = {};
  const nextId = (prefix: string) => `${prefix}-${++state.nextId}`;
  prisma.$transaction = vi.fn(async (callback: (tx: unknown) => unknown) => {
    const snapshot = structuredClone(state);
    concurrentSectionCommit = null;
    concurrentVersionCommits = [];
    try {
      return await callback(prisma);
    } catch (error) {
      Object.assign(state, snapshot);
      if (concurrentSectionCommit) state.section = concurrentSectionCommit;
      state.versions.push(...concurrentVersionCommits);
      state.simulateWorkflowTransition = null;
      concurrentSectionCommit = null;
      concurrentVersionCommits = [];
      throw error;
    }
  });
  prisma.membroProjetoTcc = {
    findFirst: vi.fn(
      async ({ where }: { where: Record<string, unknown> }) => {
        const membership = state.membership;
        if (
          !membership ||
          (membership.projetoId !== undefined &&
            membership.projetoId !== where.projetoId) ||
          (membership.usuarioId !== undefined &&
            membership.usuarioId !== where.usuarioId)
        ) {
          return null;
        }
        return membership;
      },
    ),
  };
  prisma.secaoTcc = {
    findMany: vi.fn(async () =>
      state.section ? [{ ...state.section }] : [],
    ),
    findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const section = state.section;
      if (!section) return null;
      return section.id === where.id && section.projetoId === where.projetoId
        ? { id: section.id }
        : null;
    }),
    findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
      state.section?.id === where.id ? { ...state.section } : null,
    ),
    findUniqueOrThrow: vi.fn(async () => {
      if (!state.section) throw new Error("section missing");
      return { ...state.section };
    }),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const transition = state.simulateWorkflowTransition;
        if (state.section && transition) {
          state.simulateWorkflowTransition = null;
          const section = state.section;
          const eventId = `concurrent-${transition.toLowerCase()}`;
          const origins =
            transition === "APPROVAL"
              ? ["MARCO_SUBMISSAO_REVISAO", "MARCO_APROVACAO"]
              : ["MARCO_SUBMISSAO_REVISAO"];
          for (let index = 0; index < origins.length; index += 1) {
            const origin = origins[index];
            const version = {
              id: `concurrent-version-${index}`,
              secaoId: section.id,
              numeroVersao: state.versions.length + index + 1,
              origem: origin,
              resumo: `workflow:${eventId}`,
            };
            state.versions.push(version);
            concurrentVersionCommits.push(version);
          }
          section.status =
            transition === "APPROVAL" ? "CONCLUIDA" : "EM_REVISAO";
          section.revisaoAtual =
            Number(section.revisaoAtual) + origins.length;
          concurrentSectionCommit = structuredClone(section);
        }
        if (
          !state.section ||
          state.section.id !== where.id ||
          state.section.projetoId !== where.projetoId ||
          state.section.revisaoAtual !== where.revisaoAtual
        ) {
          return { count: 0 };
        }
        const section = state.section;
        for (const [key, value] of Object.entries(data)) {
          if (
            key === "revisaoAtual" &&
            typeof value === "object" &&
            value !== null &&
            "increment" in value &&
            typeof value.increment === "number" &&
            typeof section.revisaoAtual === "number"
          ) {
            section.revisaoAtual += value.increment;
          } else {
            section[key] = value;
          }
        }
        return { count: 1 };
      },
    ),
  };
  prisma.versaoSecaoTcc = {
    findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const matches = state.versions.filter(
        (version) =>
          version.secaoId === where.secaoId &&
          (where.id === undefined || version.id === where.id) &&
          (where.origem === undefined ||
            (typeof where.origem === "object" &&
              where.origem !== null &&
              "in" in where.origem &&
              Array.isArray(where.origem.in) &&
              where.origem.in.includes(version.origem))),
      );
      return (
        matches.sort(
          (a, b) => (b.numeroVersao ?? 0) - (a.numeroVersao ?? 0),
        )[0] ?? null
      );
    }),
    findMany: vi.fn(
      async ({ where }: { where?: Record<string, unknown> } = {}) => {
        const sectionFilter = where?.secaoId as { in?: string[] } | undefined;
        const originFilter = where?.origem as { in?: string[] } | undefined;
        return state.versions
          .filter(
            (version) =>
              (where?.secaoId === undefined
                ? true
                : sectionFilter?.in
                  ? sectionFilter.in.includes(String(version.secaoId))
                  : version.secaoId === where.secaoId) &&
              (originFilter?.in
                ? originFilter.in.includes(String(version.origem))
                : true),
          )
          .sort(
            (left, right) =>
              String(left.secaoId).localeCompare(String(right.secaoId)) ||
              Number(right.numeroVersao) - Number(left.numeroVersao),
          );
      },
    ),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (state.failNextVersionCreate) {
        state.failNextVersionCreate = false;
        throw new Error("snapshot write failed");
      }
      const version = { id: nextId("version"), criadoEm: new Date(), ...data };
      state.versions.push(version);
      return version;
    }),
  };
  prisma.comentarioSecaoTcc = {
    findMany: vi.fn(
      async ({ where }: { where: Record<string, unknown> }) =>
        state.comments.filter(
          (comment) =>
            comment.secaoId === where.secaoId &&
            (where.escopo === undefined || comment.escopo === where.escopo),
        ),
    ),
    findFirst: vi.fn(
      async ({ where }: { where: Record<string, unknown> }) =>
        state.comments.find(
          (comment) =>
            comment.id === where.id && comment.secaoId === where.secaoId,
        ) ?? null,
    ),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      const comment = {
        id: nextId("comment"),
        criadoEm: new Date(),
        atualizadoEm: new Date(),
        resolvido: false,
        ...data,
      };
      state.comments.push(comment);
      return comment;
    }),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const comment = state.comments.find((entry) => entry.id === where.id);
        if (!comment) throw new Error("comment missing");
        Object.assign(comment, data);
        return comment;
      },
    ),
    delete: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const index = state.comments.findIndex((entry) => entry.id === where.id);
      if (index < 0) throw new Error("comment missing");
      return state.comments.splice(index, 1)[0];
    }),
  };
  prisma.arquivoTcc = {
    findMany: vi.fn(
      async ({ where }: { where: Record<string, unknown> }) => {
        const idFilter =
          typeof where.id === "object" &&
          where.id !== null &&
          "in" in where.id &&
          Array.isArray(where.id.in)
            ? where.id.in
            : null;
        return state.files.filter(
          (file) =>
            file.projetoId === where.projetoId &&
            (!idFilter || idFilter.includes(file.id)),
        );
      },
    ),
    findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
      state.files.find((file) => file.id === where.id) ?? null,
    ),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      const file = {
        id: nextId("file"),
        criadoEm: new Date(),
        ...data,
      };
      state.files.push(file);
      return file;
    }),
  };

  const writeTccFile = vi.fn(
    async (key: string, content: Uint8Array) => {
      state.storedFiles.set(key, Uint8Array.from(content));
    },
  );
  const readTccFile = vi.fn(async (key: string) => {
    const file = state.storedFiles.get(key);
    if (!file) throw new Error("storage missing");
    return Buffer.from(file);
  });
  const removeTccFile = vi.fn(async (key: string) => {
    state.storedFiles.delete(key);
  });
  return {
    prisma,
    state,
    writeTccFile,
    readTccFile,
    removeTccFile,
  };
});

vi.mock("../prisma", () => ({ prisma: mocks.prisma }));
vi.mock("./file-storage", () => ({
  writeTccFile: mocks.writeTccFile,
  readTccFile: mocks.readTccFile,
  removeTccFile: mocks.removeTccFile,
}));

import {
  getTccSection,
  createTccSectionVersion,
  restoreTccSectionVersion,
  updateTccSection,
} from "./section-service";
import {
  createTccSectionComment,
  deleteTccSectionComment,
  listTccSectionComments,
  updateTccSectionComment,
} from "./comment-service";
import {
  getTccProjectFile,
  listTccProjectFiles,
  uploadTccProjectFile,
} from "./file-service";
import { TccApiError } from "./errors";
import { TCC_FILE_MAX_SIZE_BYTES } from "./file-config";

const paragraphId = "00000000-0000-4000-8000-000000000001";
const textId = "00000000-0000-4000-8000-000000000002";

function documentWithText(text: string) {
  return {
    schemaVersion: 1,
    documentId: "document-a",
    blocks: [
      {
        type: "paragraph",
        blockId: paragraphId,
        content: [{ type: "text", blockId: textId, text }],
      },
    ],
  };
}

function asArrayBuffer(bytes: Buffer): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

describe("serviços de seções, comentários, versões e arquivos TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.section = {
      id: "section-a",
      projetoId: "project-a",
      secaoPaiId: null,
      ordem: 1,
      titulo: "Introdução",
      categoria: "conteudo",
      modo: "MANUAL",
      conteudoJson: documentWithText("Texto original."),
      revisaoAtual: 0,
      status: "RASCUNHO",
      concluida: false,
      dataInicioPrevista: null,
      dataEntregaPrevista: null,
    };
    mocks.state.membership = { papel: "PROPRIETARIO", ativo: true };
    mocks.state.versions = [];
    mocks.state.comments = [];
    mocks.state.files = [];
    mocks.state.storedFiles.clear();
    mocks.state.failNextVersionCreate = false;
    mocks.state.simulateWorkflowTransition = null;
    mocks.state.nextId = 0;
  });

  it("nega acesso de quem não é membro sem revelar a seção", async () => {
    mocks.state.membership = null;
    await expect(
      updateTccSection("outsider", "section-a", {
        revisaoEsperada: 0,
        titulo: "Alteração",
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("nega edição de seção a um membro sem papel editor", async () => {
    mocks.state.membership = {
      papel: "ORIENTADOR",
      ativo: true,
      projetoId: "project-a",
      usuarioId: "advisor",
    };
    await expect(
      updateTccSection("advisor", "section-a", {
        revisaoEsperada: 0,
        titulo: "Alteração",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("isola seções de projetos diferentes mesmo quando o solicitante tem outro vínculo", async () => {
    mocks.state.membership = {
      papel: "PROPRIETARIO",
      ativo: true,
      projetoId: "project-a",
      usuarioId: "owner",
    };
    if (mocks.state.section) mocks.state.section.projetoId = "project-b";

    await expect(getTccSection("owner", "section-a")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("rejeita referências de arquivo pertencentes a outro projeto", async () => {
    mocks.state.files.push({
      id: "foreign-file",
      projetoId: "project-b",
      chaveStorage: "storage-key",
    });
    const content = {
      schemaVersion: 1,
      documentId: "document-a",
      blocks: [
        {
          type: "fileRef",
          blockId: paragraphId,
          fileId: "foreign-file",
        },
      ],
    };

    await expect(
      updateTccSection("owner", "section-a", {
        revisaoEsperada: 0,
        conteudoJson: content,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(mocks.state.section?.revisaoAtual).toBe(0);
    expect(mocks.state.versions).toHaveLength(0);
  });

  it("faz CAS da revisão, retorna 409 com estado atual e preserva o conteúdo vencedor", async () => {
    await updateTccSection("owner", "section-a", {
      revisaoEsperada: 0,
      conteudoJson: documentWithText("Vencedor."),
    });

    await expect(
      updateTccSection("owner", "section-a", {
        revisaoEsperada: 0,
        conteudoJson: documentWithText("Sobrescrita indevida."),
      }),
    ).rejects.toMatchObject({
      status: 409,
      details: {
        estadoAtual: expect.objectContaining({
          revisaoAtual: 1,
          conteudoJson: documentWithText("Vencedor."),
        }),
      },
    });
    expect(mocks.state.section?.conteudoJson).toEqual(
      documentWithText("Vencedor."),
    );
    expect(mocks.state.versions).toHaveLength(1);
    expect(mocks.state.versions[0].conteudoJson).toEqual(
      documentWithText("Texto original."),
    );
  });

  it("reverte a atualização da seção se a criação do snapshot falhar na transação", async () => {
    mocks.state.failNextVersionCreate = true;

    await expect(
      updateTccSection("owner", "section-a", {
        revisaoEsperada: 0,
        conteudoJson: documentWithText("Sem snapshot, sem commit."),
      }),
    ).rejects.toThrow("snapshot write failed");

    expect(mocks.state.section?.revisaoAtual).toBe(0);
    expect(mocks.state.section?.conteudoJson).toEqual(
      documentWithText("Texto original."),
    );
    expect(mocks.state.versions).toHaveLength(0);
  });

  it("impede alteração de conteúdo enquanto o projeto aguarda revisão", async () => {
    if (mocks.state.section) mocks.state.section.status = "EM_REVISAO";
    mocks.state.versions.push({
      id: "submission-version",
      secaoId: "section-a",
      numeroVersao: 1,
      origem: "MARCO_SUBMISSAO_REVISAO",
    });

    await expect(
      updateTccSection("owner", "section-a", {
        revisaoEsperada: 0,
        conteudoJson: documentWithText("Alteração durante revisão."),
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.state.section?.revisaoAtual).toBe(0);
    expect(mocks.state.versions).toHaveLength(1);
  });

  it.each([
    ["edição", "SUBMISSION"],
    ["restauração", "APPROVAL"],
  ] as const)(
    "rejeita %s quando a transição de fluxo vence a corrida",
    async (operation, transition) => {
      const historicalVersion =
        operation === "restauração"
          ? await createTccSectionVersion("owner", "section-a", {
              resumo: "Versão anterior",
            })
          : null;
      mocks.state.simulateWorkflowTransition = transition;

      const write =
        operation === "edição"
          ? updateTccSection("owner", "section-a", {
              revisaoEsperada: 0,
              conteudoJson: documentWithText("Edição atrasada."),
            })
          : restoreTccSectionVersion(
              "owner",
              "section-a",
              historicalVersion!.id,
              { revisaoEsperada: 0 },
            );

      await expect(write).rejects.toMatchObject({ status: 409 });
      expect(mocks.state.section?.status).toBe(
        transition === "APPROVAL" ? "CONCLUIDA" : "EM_REVISAO",
      );
      expect(mocks.state.section?.revisaoAtual).toBe(
        transition === "APPROVAL" ? 2 : 1,
      );
    },
  );

  it.each(["edição", "restauração"] as const)(
    "bloqueia %s depois da aprovação",
    async (operation) => {
      const historicalVersion =
        operation === "restauração"
          ? await createTccSectionVersion("owner", "section-a", {
              resumo: "Versão anterior",
            })
          : null;
      if (mocks.state.section) mocks.state.section.status = "CONCLUIDA";
      mocks.state.versions.push({
        id: "approval-version",
        secaoId: "section-a",
        numeroVersao: 2,
        origem: "MARCO_APROVACAO",
        resumo: "workflow:approval-event",
      });

      const write =
        operation === "edição"
          ? updateTccSection("owner", "section-a", {
              revisaoEsperada: 0,
              conteudoJson: documentWithText("Alteração após aprovação."),
            })
          : restoreTccSectionVersion(
              "owner",
              "section-a",
              historicalVersion!.id,
              { revisaoEsperada: 0 },
            );

      await expect(write).rejects.toMatchObject({ status: 409 });
      expect(mocks.state.section?.revisaoAtual).toBe(0);
    },
  );

  it("restaura versão antiga sem destruir o conteúdo atual, guardando snapshot de segurança", async () => {
    const original = await createTccSectionVersion("owner", "section-a", {
      resumo: "Versão inicial",
    });
    await updateTccSection("owner", "section-a", {
      revisaoEsperada: 0,
      conteudoJson: documentWithText("Conteúdo atual."),
    });

    const restored = await restoreTccSectionVersion(
      "owner",
      "section-a",
      original.id,
      { revisaoEsperada: 1, resumo: "Restauração" },
    );

    expect(restored.revisaoAtual).toBe(2);
    expect(restored.conteudoJson).toEqual(documentWithText("Texto original."));
    expect(mocks.state.versions).toHaveLength(3);
    expect(mocks.state.versions[2]).toMatchObject({
      origem: "RESTAURACAO_SEGURANCA",
      revisaoBase: 1,
      conteudoJson: documentWithText("Conteúdo atual."),
    });
  });

  it("cria comentários gerais e de trecho e atualiza o estado da âncora", async () => {
    const general = await createTccSectionComment("owner", "section-a", {
      escopo: "GERAL",
      conteudo: "Comentário geral",
    });
    const anchored = await createTccSectionComment("owner", "section-a", {
      escopo: "TRECHO",
      blockId: paragraphId,
      trechoCitado: "original",
      offsetInicio: 6,
      offsetFim: 14,
      conteudo: "Comentário contextual",
    });
    expect(general.escopo).toBe("GERAL");
    expect(anchored.estadoAncora).toBe("ATIVO");

    await updateTccSection("owner", "section-a", {
      revisaoEsperada: 0,
      conteudoJson: documentWithText("Texto substituído."),
    });
    expect((await listTccSectionComments("owner", "section-a"))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: anchored.id,
          blockId: paragraphId,
          estadoAncora: "TEXTO_ALTERADO",
        }),
      ]),
    );

    await updateTccSection("owner", "section-a", {
      revisaoEsperada: 1,
      conteudoJson: { schemaVersion: 1, documentId: "document-a", blocks: [] },
    });
    expect((await listTccSectionComments("owner", "section-a"))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: anchored.id,
          estadoAncora: "BLOCO_REMOVIDO",
        }),
      ]),
    );
  });

  it("permite editar, resolver, reabrir e remover comentário próprio", async () => {
    const comment = await createTccSectionComment("owner", "section-a", {
      escopo: "GERAL",
      conteudo: "Comentário original",
    });
    const resolved = await updateTccSectionComment(
      "owner",
      "section-a",
      comment.id,
      { conteudo: "Comentário revisado", resolvido: true },
    );
    expect(resolved).toMatchObject({
      conteudo: "Comentário revisado",
      resolvido: true,
    });

    const reopened = await updateTccSectionComment(
      "owner",
      "section-a",
      comment.id,
      { resolvido: false },
    );
    expect(reopened.resolvido).toBe(false);
    await deleteTccSectionComment("owner", "section-a", comment.id);
    expect(mocks.state.comments).toHaveLength(0);
  });

  it.each(["ORIENTADOR", "REVISOR"] as const)(
    "permite ao papel %s resolver/reabrir comentários alheios, sem editar ou remover",
    async (papel) => {
      const comment = await createTccSectionComment("owner", "section-a", {
        escopo: "GERAL",
        conteudo: "Comentário de outra pessoa",
      });
      mocks.state.membership = {
        papel,
        ativo: true,
        projetoId: "project-a",
        usuarioId: "reviewer",
      };

      expect(
        await updateTccSectionComment(
          "reviewer",
          "section-a",
          comment.id,
          { resolvido: true },
        ),
      ).toMatchObject({ resolvido: true });
      expect(
        await updateTccSectionComment(
          "reviewer",
          "section-a",
          comment.id,
          { resolvido: false },
        ),
      ).toMatchObject({ resolvido: false });

      await expect(
        updateTccSectionComment(
          "reviewer",
          "section-a",
          comment.id,
          { conteudo: "Alteração não permitida" },
        ),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        deleteTccSectionComment("reviewer", "section-a", comment.id),
      ).rejects.toMatchObject({ status: 403 });
    },
  );

  it("armazena upload fora do JSON, fornece metadados e protege o download por projeto", async () => {
    const pdf = Buffer.from("%PDF-1.7\nconteúdo");
    const upload = await uploadTccProjectFile(
      "owner",
      "project-a",
      { categoria: "ANEXO_DOCUMENTO" },
      {
        name: "referência.pdf",
        type: "application/pdf",
        size: pdf.length,
        arrayBuffer: async () => asArrayBuffer(pdf),
      },
    );
    expect(upload).toMatchObject({
      nomeOriginal: "referência.pdf",
      mimeType: "application/pdf",
      tamanhoBytes: pdf.length,
      categoria: "ANEXO_DOCUMENTO",
    });
    expect(upload).not.toHaveProperty("chaveStorage");
    expect(await listTccProjectFiles("owner", "project-a")).toEqual([
      expect.objectContaining({ id: upload.id, tamanhoBytes: pdf.length }),
    ]);
    expect(mocks.state.section?.conteudoJson).toEqual(
      documentWithText("Texto original."),
    );

    const downloaded = await getTccProjectFile("owner", upload.id);
    expect(downloaded.content).toEqual(pdf);
    mocks.state.membership = null;
    await expect(getTccProjectFile("outsider", upload.id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("nega upload não autorizado antes de ler bytes do arquivo", async () => {
    mocks.state.membership = null;
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(4));

    await expect(
      uploadTccProjectFile(
        "outsider",
        "project-a",
        { categoria: "ANEXO_DOCUMENTO" },
        {
          name: "arquivo.pdf",
          type: "application/pdf",
          size: 4,
          arrayBuffer,
        },
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(mocks.writeTccFile).not.toHaveBeenCalled();
  });

  it("rejeita upload acima do limite antes de ler o arquivo", async () => {
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(1));
    await expect(
      uploadTccProjectFile(
        "owner",
        "project-a",
        { categoria: "ANEXO_DOCUMENTO" },
        {
          name: "arquivo.pdf",
          type: "application/pdf",
          size: TCC_FILE_MAX_SIZE_BYTES + 1,
          arrayBuffer,
        },
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(mocks.writeTccFile).not.toHaveBeenCalled();
  });

  it("rejeita arquivo com MIME permitido mas assinatura incompatível", async () => {
    const fakePdf = Buffer.from("<html>arquivo não PDF</html>");
    await expect(
      uploadTccProjectFile(
        "owner",
        "project-a",
        { categoria: "ANEXO_DOCUMENTO" },
        {
          name: "arquivo.pdf",
          type: "application/pdf",
          size: fakePdf.length,
          arrayBuffer: async () => asArrayBuffer(fakePdf),
        },
      ),
    ).rejects.toBeInstanceOf(TccApiError);
    expect(mocks.writeTccFile).not.toHaveBeenCalled();
  });
});
