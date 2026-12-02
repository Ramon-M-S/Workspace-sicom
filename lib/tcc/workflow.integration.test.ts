import "dotenv/config";

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../prisma";
import { updateTccSection } from "./section-service";
import {
  getTccProjectReadiness,
  transitionTccProject,
} from "./workflow-service";
import { toPrismaJsonObject } from "./prisma-json";

async function isPostgresAvailable(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P1001"
    ) {
      console.info(
        "[workflow.integration] PostgreSQL indisponível; testes de integração ignorados.",
      );
      return false;
    }
    throw error;
  }
}

let postgresAvailable = false;

function integrationTest(name: string, run: () => Promise<void>) {
  it(name, async ({ skip }) => {
    if (!postgresAvailable) skip();
    await run();
  });
}

const created = {
  projectIds: [] as string[],
  modelVersionIds: [] as string[],
  modelIds: [] as string[],
  userIds: [] as string[],
};

function createSnapshot(sectionCount: number) {
  return {
    schemaVersion: 1,
    modelId: "workflow-integration",
    name: "Modelo de integração",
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
    sections: Array.from({ length: sectionCount }, (_, index) => ({
      key: `secao-${index + 1}`,
      title: `Seção ${index + 1}`,
      category: "conteudo",
      mode: "manual",
      required: true,
      numbered: true,
      order: index + 1,
      subsections: [],
    })),
    automaticElements: [],
  };
}

async function createUser(prefix: string, label: string) {
  const id = `${prefix}-${label}`;
  created.userIds.push(id);
  return prisma.usuario.create({
    data: {
      id,
      nome: `${label} integração`,
      email: `${id}@integration.invalid`,
      senhaHash: "integration-only-placeholder",
    },
  });
}

async function createFixture(sectionCount = 1) {
  const prefix = `tcc6-it-${randomUUID()}`;
  const user = await createUser(prefix, "owner");
  const modelId = `${prefix}-model`;
  const modelVersionId = `${prefix}-model-version`;
  const projectId = `${prefix}-project`;
  created.modelIds.push(modelId);
  created.modelVersionIds.push(modelVersionId);
  created.projectIds.push(projectId);

  await prisma.modeloInstitucional.create({
    data: { id: modelId, nome: `${prefix} model` },
  });
  const snapshot = createSnapshot(sectionCount);
  await prisma.versaoModeloInstitucional.create({
    data: {
      id: modelVersionId,
      modeloInstitucionalId: modelId,
      numeroVersao: 1,
      status: "PUBLICADA",
      definicaoJson: toPrismaJsonObject(snapshot),
      publicadoEm: new Date(),
    },
  });
  await prisma.projetoTcc.create({
    data: {
      id: projectId,
      versaoModeloId: modelVersionId,
      snapshotModeloJson: toPrismaJsonObject(snapshot),
      titulo: `${prefix} project`,
    },
  });
  await prisma.membroProjetoTcc.create({
    data: {
      projetoId: projectId,
      usuarioId: user.id,
      papel: "PROPRIETARIO",
    },
  });

  const sectionIds: string[] = [];
  for (let index = 0; index < sectionCount; index += 1) {
    const sectionId = `${prefix}-section-${index + 1}`;
    sectionIds.push(sectionId);
    await prisma.secaoTcc.create({
      data: {
        id: sectionId,
        projetoId: projectId,
        ordem: index + 1,
        titulo: `Seção ${index + 1}`,
        categoria: "conteudo",
        status: "CONCLUIDA",
        concluida: true,
        conteudoJson: toPrismaJsonObject({
          schemaVersion: 1,
          documentId: `${prefix}-document-${index + 1}`,
          blocks: [],
        }),
      },
    });
  }

  return { prefix, userId: user.id, projectId, sectionIds };
}

async function createMilestone(
  sectionId: string,
  userId: string,
  numeroVersao: number,
  origem: string,
  resumo: string,
) {
  const section = await prisma.secaoTcc.findUniqueOrThrow({
    where: { id: sectionId },
  });
  return prisma.versaoSecaoTcc.create({
    data: {
      secaoId: sectionId,
      numeroVersao,
      revisaoBase: section.revisaoAtual,
      conteudoJson: toPrismaJsonObject(section.conteudoJson),
      origem,
      resumo,
      autorUsuarioId: userId,
    },
  });
}

async function removeFixtureRecords() {
  await prisma.projetoTcc.deleteMany({
    where: { id: { in: created.projectIds } },
  });
  await prisma.versaoModeloInstitucional.deleteMany({
    where: { id: { in: created.modelVersionIds } },
  });
  await prisma.modeloInstitucional.deleteMany({
    where: { id: { in: created.modelIds } },
  });
  await prisma.usuario.deleteMany({ where: { id: { in: created.userIds } } });
  created.projectIds.length = 0;
  created.modelVersionIds.length = 0;
  created.modelIds.length = 0;
  created.userIds.length = 0;
}

describe("fluxo TCC com PostgreSQL real", () => {
  beforeAll(async () => {
    postgresAvailable = await isPostgresAvailable();
  });
  afterEach(async () => {
    if (postgresAvailable) await removeFixtureRecords();
  });
  afterAll(() => prisma.$disconnect());

  integrationTest("aplica CAS concorrente por revisaoEsperada: uma atualização vence e outra recebe 409", async () => {
    const fixture = await createFixture();
    const attempts = await Promise.allSettled([
      updateTccSection(fixture.userId, fixture.sectionIds[0], {
        revisaoEsperada: 0,
        titulo: "Título vencedor A",
      }),
      updateTccSection(fixture.userId, fixture.sectionIds[0], {
        revisaoEsperada: 0,
        titulo: "Título vencedor B",
      }),
    ]);

    expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
    const conflict = attempts.find(
      (attempt) => attempt.status === "rejected",
    );
    expect(conflict).toMatchObject({
      status: "rejected",
      reason: { status: 409 },
    });

    const stored = await prisma.secaoTcc.findUniqueOrThrow({
      where: { id: fixture.sectionIds[0] },
    });
    expect(stored.revisaoAtual).toBe(1);
    expect(["Título vencedor A", "Título vencedor B"]).toContain(stored.titulo);
  });

  integrationTest("serializa edição concorrente com submissão e preserva uma única vencedora", async () => {
    const fixture = await createFixture();
    const [edit, submit] = await Promise.allSettled([
      updateTccSection(fixture.userId, fixture.sectionIds[0], {
        revisaoEsperada: 0,
        titulo: "Título concorrente",
      }),
      transitionTccProject(fixture.userId, fixture.projectId, {
        acao: "SUBMETER_PARA_REVISAO",
      }),
    ]);

    expect([edit, submit].filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = [edit, submit].find(
      (result) => result.status === "rejected",
    );
    expect(rejected).toMatchObject({
      status: "rejected",
      reason: { status: 409 },
    });

    const stored = await prisma.secaoTcc.findUniqueOrThrow({
      where: { id: fixture.sectionIds[0] },
    });
    if (submit.status === "fulfilled") {
      expect(stored.status).toBe("EM_REVISAO");
      expect(stored.revisaoAtual).toBe(1);
    } else {
      expect(stored.titulo).toBe("Título concorrente");
      expect(stored.status).toBe("CONCLUIDA");
      expect(stored.revisaoAtual).toBe(1);
    }
  });

  integrationTest("bloqueia edição durante corrida com aprovação e permite apenas a aprovação", async () => {
    const fixture = await createFixture();
    await transitionTccProject(fixture.userId, fixture.projectId, {
      acao: "SUBMETER_PARA_REVISAO",
    });
    const reviewer = await createUser(fixture.prefix, "reviewer");
    await prisma.membroProjetoTcc.create({
      data: {
        projetoId: fixture.projectId,
        usuarioId: reviewer.id,
        papel: "REVISOR",
      },
    });

    const [edit, approval] = await Promise.allSettled([
      updateTccSection(fixture.userId, fixture.sectionIds[0], {
        revisaoEsperada: 1,
        titulo: "Edição não permitida",
      }),
      transitionTccProject(reviewer.id, fixture.projectId, {
        acao: "APROVAR",
      }),
    ]);

    expect(edit).toMatchObject({
      status: "rejected",
      reason: { status: 409 },
    });
    expect(approval.status).toBe("fulfilled");
    const stored = await prisma.secaoTcc.findUniqueOrThrow({
      where: { id: fixture.sectionIds[0] },
    });
    expect(stored).toMatchObject({
      titulo: "Seção 1",
      status: "CONCLUIDA",
      concluida: true,
      revisaoAtual: 2,
    });
  });

  integrationTest("faz rollback real da transação e detecta marcos divergentes entre seções", async () => {
    const fixture = await createFixture(2);
    await createMilestone(
      fixture.sectionIds[0],
      fixture.userId,
      1,
      "MANUAL",
      "Versão existente",
    );

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.secaoTcc.update({
          where: { id: fixture.sectionIds[0] },
          data: { titulo: "Não deve persistir", revisaoAtual: { increment: 1 } },
        });
        await tx.versaoSecaoTcc.create({
          data: {
            secaoId: fixture.sectionIds[0],
            numeroVersao: 1,
            revisaoBase: 0,
            conteudoJson: toPrismaJsonObject({
              schemaVersion: 1,
              documentId: "rollback-document",
              blocks: [],
            }),
            origem: "MANUAL",
            autorUsuarioId: fixture.userId,
          },
        });
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    const unchanged = await prisma.secaoTcc.findUniqueOrThrow({
      where: { id: fixture.sectionIds[0] },
    });
    expect(unchanged).toMatchObject({
      titulo: "Seção 1",
      revisaoAtual: 0,
    });
    expect(
      await prisma.versaoSecaoTcc.count({
        where: { secaoId: fixture.sectionIds[0] },
      }),
    ).toBe(1);

    await createMilestone(
      fixture.sectionIds[0],
      fixture.userId,
      2,
      "MARCO_SUBMISSAO_REVISAO",
      "workflow:event-a",
    );
    await createMilestone(
      fixture.sectionIds[1],
      fixture.userId,
      1,
      "MARCO_SUBMISSAO_REVISAO",
      "workflow:event-a",
    );
    await createMilestone(
      fixture.sectionIds[0],
      fixture.userId,
      3,
      "MARCO_DEVOLUCAO_AJUSTES",
      "workflow:event-b",
    );
    await createMilestone(
      fixture.sectionIds[1],
      fixture.userId,
      2,
      "MARCO_DEVOLUCAO_AJUSTES",
      "workflow:event-b",
    );

    const readiness = await getTccProjectReadiness(
      fixture.userId,
      fixture.projectId,
    );
    expect(readiness.estado).toBe("DEVOLVIDO_PARA_AJUSTES");

    await createMilestone(
      fixture.sectionIds[1],
      fixture.userId,
      3,
      "MARCO_SUBMISSAO_REVISAO",
      "workflow:event-c",
    );
    await expect(
      getTccProjectReadiness(fixture.userId, fixture.projectId),
    ).rejects.toMatchObject({ status: 409 });
  });
});
