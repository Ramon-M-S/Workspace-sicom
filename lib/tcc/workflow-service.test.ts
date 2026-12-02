import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state: {
    membership: { projetoId: string; usuarioId: string; papel: string; ativo: boolean } | null;
    project: Record<string, unknown> | null;
    sections: Array<Record<string, unknown>>;
    versions: Array<Record<string, unknown>>;
    nextId: number;
  } = {
    membership: null,
    project: null,
    sections: [],
    versions: [],
    nextId: 0,
  };
  const prisma: Record<string, unknown> = {};
  prisma.$transaction = vi.fn(async (callback: (tx: unknown) => unknown) => {
    const snapshot = structuredClone(state);
    try {
      return await callback(prisma);
    } catch (error) {
      Object.assign(state, snapshot);
      throw error;
    }
  });
  prisma.membroProjetoTcc = {
    findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const membership = state.membership;
      return membership &&
        membership.projetoId === where.projetoId &&
        membership.usuarioId === where.usuarioId &&
        membership.ativo
        ? membership
        : null;
    }),
  };
  prisma.projetoTcc = {
    findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
      state.project && state.project.id === where.id ? state.project : null,
    ),
  };
  prisma.secaoTcc = {
    findMany: vi.fn(async () => state.sections),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const section = state.sections.find(
          (entry) =>
            entry.id === where.id &&
            entry.projetoId === where.projetoId &&
            entry.revisaoAtual === where.revisaoAtual &&
            (where.status === "EM_REVISAO"
              ? entry.status === "EM_REVISAO"
              : entry.status !== "EM_REVISAO"),
        );
        if (!section) return { count: 0 };
        const revision = data.revisaoAtual as
          | { increment?: number }
          | undefined;
        if (typeof revision?.increment === "number") {
          section.revisaoAtual =
            Number(section.revisaoAtual) + revision.increment;
        }
        for (const [key, value] of Object.entries(data)) {
          if (key !== "revisaoAtual") section[key] = value;
        }
        return { count: 1 };
      },
    ),
  };
  prisma.arquivoTcc = {
    findMany: vi.fn(async () => []),
  };
  prisma.versaoSecaoTcc = {
    findMany: vi.fn(
      async ({ where }: { where: Record<string, unknown> }) => {
        const sectionFilter = where.secaoId as { in?: string[] } | undefined;
        const originFilter = where.origem as { in?: string[] } | undefined;
        return state.versions
          .filter(
            (entry) =>
              sectionFilter?.in?.includes(String(entry.secaoId)) &&
              originFilter?.in?.includes(String(entry.origem)),
          )
          .sort(
            (left, right) =>
              String(left.secaoId).localeCompare(String(right.secaoId)) ||
              Number(right.numeroVersao) - Number(left.numeroVersao),
          );
      },
    ),
    findFirst: vi.fn(
      async ({
        where,
      }: {
        where: Record<string, unknown>;
      }) => {
        let matches = state.versions.filter(
          (entry) => entry.secaoId === where.secaoId,
        );
        const originFilter = where.origem as { in?: string[] } | undefined;
        if (originFilter?.in) {
          matches = matches.filter((entry) =>
            originFilter.in?.includes(String(entry.origem)),
          );
        }
        matches.sort(
          (left, right) =>
            Number(right.numeroVersao) - Number(left.numeroVersao),
        );
        return matches[0] ?? null;
      },
    ),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      const version = {
        id: `version-${++state.nextId}`,
        numeroVersao: data.numeroVersao,
        ...data,
      };
      state.versions.push(version);
      return version;
    }),
  };
  return { state, prisma };
});

vi.mock("../prisma", () => ({ prisma: mocks.prisma }));

import {
  getTccProjectReadiness,
  transitionTccProject,
} from "./workflow-service";

function createSnapshot() {
  return {
    schemaVersion: 1,
    modelId: "modelo",
    name: "Modelo",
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
    sections: [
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
    ],
    automaticElements: [],
  };
}

function seed(
  papel = "PROPRIETARIO",
  state: "draft" | "review" = "draft",
  memberProject = "project-a",
) {
  mocks.state.membership = {
    projetoId: memberProject,
    usuarioId: "user-a",
    papel,
    ativo: true,
  };
  mocks.state.project = {
    id: "project-a",
    snapshotModeloJson: createSnapshot(),
    titulo: "Projeto de teste",
    subtitulo: null,
    instituicao: null,
    programa: null,
    cidade: null,
    anoConclusao: null,
    autores: [],
  };
  mocks.state.sections = [
    {
      id: "section-a",
      projetoId: "project-a",
      secaoPaiId: null,
      ordem: 1,
      titulo: "Conteúdo",
      categoria: "conteudo",
      status: state === "review" ? "EM_REVISAO" : "CONCLUIDA",
      concluida: true,
      revisaoAtual: 3,
      conteudoJson: {
        schemaVersion: 1,
        documentId: "documento",
        blocks: [],
      },
      comentarios: [],
    },
  ];
  mocks.state.versions =
    state === "review"
      ? [
          {
            id: "submission-version",
            secaoId: "section-a",
            numeroVersao: 1,
            origem: "MARCO_SUBMISSAO_REVISAO",
            resumo: "workflow:submission-event",
          },
        ]
      : [];
  mocks.state.nextId = 0;
}

describe("fluxo de transição de projetos TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seed();
  });

  it.each(["PROPRIETARIO", "COAUTOR_EDITOR"])(
    "permite submissão do papel %s e gera snapshot de marco",
    async (papel) => {
      seed(papel);

      const result = await transitionTccProject("user-a", "project-a", {
        acao: "SUBMETER_PARA_REVISAO",
      });

      expect(result.estado).toBe("EM_REVISAO");
      expect(result.snapshots).toHaveLength(1);
      expect(result.snapshots[0].origem).toBe("MARCO_SUBMISSAO_REVISAO");
      expect(mocks.state.sections[0].status).toBe("EM_REVISAO");
      expect(mocks.state.sections[0].revisaoAtual).toBe(4);
    },
  );

  it.each(["ORIENTADOR", "REVISOR"])(
    "permite aprovação do papel %s somente durante revisão",
    async (papel) => {
      seed(papel, "review");

      const result = await transitionTccProject("user-a", "project-a", {
        acao: "APROVAR",
      });

      expect(result.estado).toBe("APROVADO");
      expect(mocks.state.sections[0]).toMatchObject({
        status: "CONCLUIDA",
        concluida: true,
      });
    },
  );

  it.each([
    ["PROPRIETARIO", "APROVAR"],
    ["COAUTOR_EDITOR", "APROVAR"],
    ["ORIENTADOR", "SUBMETER_PARA_REVISAO"],
    ["REVISOR", "SUBMETER_PARA_REVISAO"],
  ])("nega a combinação papel/ação %s/%s", async (papel, acao) => {
    seed(papel, acao === "APROVAR" ? "review" : "draft");

    await expect(
      transitionTccProject("user-a", "project-a", { acao }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("retorna 404 para terceiro sem vínculo e não revela outro projeto", async () => {
    seed("PROPRIETARIO", "draft", "project-b");

    await expect(
      getTccProjectReadiness("user-a", "project-a"),
    ).rejects.toMatchObject({ status: 404 });
    expect(mocks.state.sections[0].status).toBe("CONCLUIDA");
  });

  it.each([
    ["estado", "MARCO_DEVOLUCAO_AJUSTES", "workflow:review-event"],
    ["evento", "MARCO_SUBMISSAO_REVISAO", "workflow:other-event"],
  ])(
    "retorna 409 quando os marcos divergem entre seções (%s)",
    async (_difference, secondOrigin, secondSummary) => {
      seed("PROPRIETARIO", "review");
      mocks.state.versions[0].resumo = "workflow:review-event";
      mocks.state.sections.push({
        ...mocks.state.sections[0],
        id: "section-b",
        ordem: 2,
      });
      mocks.state.versions.push({
        id: "second-section-milestone",
        secaoId: "section-b",
        numeroVersao: 1,
        origem: secondOrigin,
        resumo: secondSummary,
      });

      await expect(
        getTccProjectReadiness("user-a", "project-a"),
      ).rejects.toMatchObject({ status: 409 });
    },
  );

  it("rejeita ações de revisão fora do estado de revisão sem mutação", async () => {
    seed("REVISOR", "draft");

    await expect(
      transitionTccProject("user-a", "project-a", { acao: "APROVAR" }),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.state.versions).toHaveLength(0);
    expect(mocks.state.sections[0].status).toBe("CONCLUIDA");
  });

  it("não aprova enquanto houver comentários pendentes", async () => {
    seed("ORIENTADOR", "review");
    mocks.state.sections[0].comentarios = [
      { id: "comment-a", conteudo: "Revisar", resolvido: false },
    ];

    await expect(
      transitionTccProject("user-a", "project-a", { acao: "APROVAR" }),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.state.sections[0].status).toBe("EM_REVISAO");
    expect(mocks.state.versions).toHaveLength(1);
  });

  it("registra justificativa ao devolver para ajustes", async () => {
    seed("ORIENTADOR", "review");

    const result = await transitionTccProject("user-a", "project-a", {
      acao: "DEVOLVER_PARA_AJUSTES",
      justificativa: "Revisar a metodologia.",
    });

    expect(result.estado).toBe("DEVOLVIDO_PARA_AJUSTES");
    expect(result.snapshots[0].resumo).toContain(
      "Revisar a metodologia.",
    );
    expect(mocks.state.sections[0].status).toBe("EM_ANDAMENTO");
  });
});
