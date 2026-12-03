import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

const mocks = vi.hoisted(() => {
  const tx = {
    usuario: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    membroProjetoTcc: {
      count: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(
      async (
        operation: (transaction: typeof tx) => Promise<unknown>,
        options?: { isolationLevel?: string },
      ) => {
        void options;
        return operation(tx);
      },
    ),
  };
  return {
    tx,
    prisma,
    assertTccProjectAccess: vi.fn(),
  };
});

vi.mock("../prisma", () => ({ prisma: mocks.prisma }));
vi.mock("./project-access", () => ({
  assertTccProjectAccess: mocks.assertTccProjectAccess,
}));

import {
  addTccProjectMember,
  deactivateTccProjectMember,
  listManagedTccProjectMembers,
  updateTccProjectMember,
} from "./member-service";
import { TccProjectAccessError } from "./authorization";

const publicUser = { id: "user-b", nome: "Pessoa B", email: "b@example.com" };
const member = {
  id: "member-b",
  projetoId: "project-a",
  usuarioId: "user-b",
  papel: "REVISOR",
  ativo: true,
  usuario: publicUser,
};

describe("governança de membros de projetos TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.assertTccProjectAccess.mockResolvedValue(undefined);
    mocks.tx.membroProjetoTcc.count.mockResolvedValue(1);
  });

  it("lista membros ativos por padrão e inclui inativos somente quando solicitado", async () => {
    mocks.tx.membroProjetoTcc.findMany.mockResolvedValue([member]);

    await listManagedTccProjectMembers("owner-a", "project-a");
    expect(mocks.tx.membroProjetoTcc.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { projetoId: "project-a", ativo: true },
        include: { usuario: { select: { id: true, nome: true, email: true } } },
      }),
    );

    await listManagedTccProjectMembers("owner-a", "project-a", true);
    expect(mocks.tx.membroProjetoTcc.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { projetoId: "project-a" } }),
    );
    expect(mocks.assertTccProjectAccess).toHaveBeenCalledWith(
      mocks.tx,
      "project-a",
      "owner-a",
      "READ_PROJECT",
    );
  });

  it("adiciona por email sem selecionar campos sensíveis do usuário", async () => {
    mocks.tx.usuario.findFirst.mockResolvedValue(publicUser);
    mocks.tx.membroProjetoTcc.findUnique.mockResolvedValue(null);
    mocks.tx.membroProjetoTcc.create.mockResolvedValue(member);

    await addTccProjectMember("owner-a", "project-a", {
      email: "B@EXAMPLE.COM",
      papel: "REVISOR",
    });

    expect(mocks.tx.usuario.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: "B@EXAMPLE.COM", mode: "insensitive" } },
      select: { id: true, nome: true, email: true },
    });
    expect(mocks.tx.membroProjetoTcc.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ usuarioId: "user-b", ativo: true }),
        include: { usuario: { select: { id: true, nome: true, email: true } } },
      }),
    );
    expect(mocks.prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: "Serializable" },
    );
  });

  it("reativa associação existente sem criar uma segunda linha", async () => {
    mocks.tx.usuario.findUnique.mockResolvedValue(publicUser);
    mocks.tx.membroProjetoTcc.findUnique.mockResolvedValue({
      id: "member-b",
      ativo: false,
    });
    mocks.tx.membroProjetoTcc.update.mockResolvedValue(member);

    await addTccProjectMember("owner-a", "project-a", {
      usuarioId: "user-b",
      papel: "REVISOR",
    });

    expect(mocks.tx.membroProjetoTcc.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "member-b" },
        data: { papel: "REVISOR", ativo: true },
      }),
    );
    expect(mocks.tx.membroProjetoTcc.create).not.toHaveBeenCalled();
  });

  it("retorna 404 para usuário inexistente e 409 para membro já ativo", async () => {
    mocks.tx.usuario.findUnique.mockResolvedValue(null);
    await expect(
      addTccProjectMember("owner-a", "project-a", {
        usuarioId: "missing",
        papel: "REVISOR",
      }),
    ).rejects.toMatchObject({ status: 404 });

    mocks.tx.usuario.findUnique.mockResolvedValue(publicUser);
    mocks.tx.membroProjetoTcc.findUnique.mockResolvedValue({
      id: "member-b",
      ativo: true,
    });
    await expect(
      addTccProjectMember("owner-a", "project-a", {
        usuarioId: "user-b",
        papel: "REVISOR",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("impede rebaixar ou desativar o último proprietário ativo", async () => {
    mocks.tx.membroProjetoTcc.findFirst.mockResolvedValue({ id: "owner-member" });
    mocks.tx.membroProjetoTcc.update.mockResolvedValue({
      ...member,
      papel: "REVISOR",
      ativo: false,
    });
    mocks.tx.membroProjetoTcc.count.mockResolvedValue(0);

    await expect(
      updateTccProjectMember("owner-a", "project-a", "owner-member", {
        papel: "REVISOR",
      }),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      deactivateTccProjectMember("owner-a", "project-a", "owner-member"),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: "Serializable" },
    );
  });

  it("retorna 404 quando o membro não pertence ao projeto", async () => {
    mocks.tx.membroProjetoTcc.findFirst.mockResolvedValue(null);

    await expect(
      updateTccProjectMember("owner-a", "project-a", "member-other", {
        ativo: false,
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("propaga a autorização baseada na associação ativa", async () => {
    mocks.assertTccProjectAccess.mockRejectedValue(
      new TccProjectAccessError(403),
    );

    await expect(
      listManagedTccProjectMembers("reviewer-a", "project-a"),
    ).rejects.toBeInstanceOf(TccProjectAccessError);
  });

  it("rejeita payloads estritos inválidos como erro de validação", async () => {
    await expect(
      addTccProjectMember("owner-a", "project-a", {
        usuarioId: "user-b",
        papel: "REVISOR",
        ativo: true,
      }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });
});
