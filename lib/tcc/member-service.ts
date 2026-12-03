import { PapelMembroProjetoTcc } from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../prisma";
import { TccApiError } from "./errors";
import { assertTccProjectAccess } from "./project-access";
import {
  addProjectMemberInputSchema,
  updateProjectMemberInputSchema,
} from "./api-schemas";

const publicUserSelect = { id: true, nome: true, email: true } as const;
const publicMemberInclude = { usuario: { select: publicUserSelect } } as const;

async function assertActiveOwnerRemains(
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<void> {
  const activeOwners = await tx.membroProjetoTcc.count({
    where: {
      projetoId: projectId,
      papel: PapelMembroProjetoTcc.PROPRIETARIO,
      ativo: true,
    },
  });
  if (activeOwners === 0) {
    throw new TccApiError(
      409,
      "O projeto deve manter ao menos um proprietário ativo.",
    );
  }
}

async function runGovernanceTransaction<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(operation, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      throw new TccApiError(
        409,
        "A governança do projeto foi alterada simultaneamente. Tente novamente.",
      );
    }
    throw error;
  }
}

export async function listManagedTccProjectMembers(
  requesterId: string,
  projectId: string,
  includeInactive = false,
) {
  return prisma.$transaction(async (tx) => {
    await assertTccProjectAccess(tx, projectId, requesterId, "READ_PROJECT");
    return tx.membroProjetoTcc.findMany({
      where: {
        projetoId: projectId,
        ...(includeInactive ? {} : { ativo: true }),
      },
      orderBy: [{ papel: "asc" }, { criadoEm: "asc" }],
      include: publicMemberInclude,
    });
  });
}

export async function addTccProjectMember(
  requesterId: string,
  projectId: string,
  input: unknown,
) {
  const data = addProjectMemberInputSchema.parse(input);
  return runGovernanceTransaction(async (tx) => {
    await assertTccProjectAccess(
      tx,
      projectId,
      requesterId,
      "MANAGE_MEMBERS",
    );

    let user;
    if (data.usuarioId !== undefined) {
      user = await tx.usuario.findUnique({
          where: { id: data.usuarioId },
          select: publicUserSelect,
        });
    } else if (data.email !== undefined) {
      user = await tx.usuario.findFirst({
          where: { email: { equals: data.email, mode: "insensitive" } },
          select: publicUserSelect,
        });
    } else {
      throw new TccApiError(400, "Informe usuarioId ou email.");
    }
    if (!user) throw new TccApiError(404, "Usuário não encontrado.");

    const existing = await tx.membroProjetoTcc.findUnique({
      where: {
        projetoId_usuarioId: { projetoId: projectId, usuarioId: user.id },
      },
      select: { id: true, ativo: true },
    });
    if (existing?.ativo) {
      throw new TccApiError(409, "O usuário já é membro ativo do projeto.");
    }

    const member = existing
      ? await tx.membroProjetoTcc.update({
          where: { id: existing.id },
          data: { papel: data.papel, ativo: true },
          include: publicMemberInclude,
        })
      : await tx.membroProjetoTcc.create({
          data: {
            projetoId: projectId,
            usuarioId: user.id,
            papel: data.papel,
            ativo: true,
          },
          include: publicMemberInclude,
        });

    await assertActiveOwnerRemains(tx, projectId);
    return member;
  });
}

export async function updateTccProjectMember(
  requesterId: string,
  projectId: string,
  memberId: string,
  input: unknown,
) {
  const data = updateProjectMemberInputSchema.parse(input);
  return runGovernanceTransaction(async (tx) => {
    await assertTccProjectAccess(
      tx,
      projectId,
      requesterId,
      "MANAGE_MEMBERS",
    );
    const existing = await tx.membroProjetoTcc.findFirst({
      where: { id: memberId, projetoId: projectId },
      select: { id: true },
    });
    if (!existing) throw new TccApiError(404, "Membro não encontrado.");

    const member = await tx.membroProjetoTcc.update({
      where: { id: existing.id },
      data: { papel: data.papel, ativo: data.ativo },
      include: publicMemberInclude,
    });
    await assertActiveOwnerRemains(tx, projectId);
    return member;
  });
}

export async function deactivateTccProjectMember(
  requesterId: string,
  projectId: string,
  memberId: string,
) {
  return runGovernanceTransaction(async (tx) => {
    await assertTccProjectAccess(
      tx,
      projectId,
      requesterId,
      "MANAGE_MEMBERS",
    );
    const existing = await tx.membroProjetoTcc.findFirst({
      where: { id: memberId, projetoId: projectId },
      select: { id: true },
    });
    if (!existing) throw new TccApiError(404, "Membro não encontrado.");

    const member = await tx.membroProjetoTcc.update({
      where: { id: existing.id },
      data: { ativo: false },
      include: publicMemberInclude,
    });
    await assertActiveOwnerRemains(tx, projectId);
    return member;
  });
}
