import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UsuarioNaoAutenticadoError extends Error {
    constructor() {
      super("Usuário não autenticado.");
      this.name = "UsuarioNaoAutenticadoError";
    }
  }
  return {
    UsuarioNaoAutenticadoError,
    getUsuarioLogado: vi.fn(),
    updateTccProjectMember: vi.fn(),
    deactivateTccProjectMember: vi.fn(),
  };
});

vi.mock("@/lib/auth-utils", () => ({
  UsuarioNaoAutenticadoError: mocks.UsuarioNaoAutenticadoError,
  getUsuarioLogado: mocks.getUsuarioLogado,
}));
vi.mock("@/lib/tcc/member-service", () => ({
  updateTccProjectMember: mocks.updateTccProjectMember,
  deactivateTccProjectMember: mocks.deactivateTccProjectMember,
}));

import { DELETE, PATCH } from "./route";
import { TccApiError } from "@/lib/tcc/errors";
import { TccProjectAccessError } from "@/lib/tcc/authorization";

const updatedMember = {
  id: "member-a",
  projetoId: "project-a",
  ativo: true,
  papel: "COAUTOR_EDITOR",
  usuario: { id: "user-a", nome: "Pessoa A", email: "a@example.com" },
};

function request(method: string, body?: unknown): Request {
  return new Request(
    "http://localhost/api/tcc/projects/project-a/members/member-a",
    {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    },
  );
}

function context(projectId = "project-a", memberId = "member-a") {
  return { params: { projectId, memberId } };
}

describe("rotas de gerenciamento de membro do projeto TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUsuarioLogado.mockResolvedValue("owner-a");
    mocks.updateTccProjectMember.mockResolvedValue(updatedMember);
    mocks.deactivateTccProjectMember.mockResolvedValue({
      ...updatedMember,
      ativo: false,
    });
  });

  it("responde 401 sem sessão", async () => {
    mocks.getUsuarioLogado.mockRejectedValueOnce(
      new mocks.UsuarioNaoAutenticadoError(),
    );

    const response = await PATCH(request("PATCH", { ativo: false }), context());

    expect(response.status).toBe(401);
    expect(mocks.updateTccProjectMember).not.toHaveBeenCalled();

    mocks.getUsuarioLogado.mockRejectedValueOnce(
      new mocks.UsuarioNaoAutenticadoError(),
    );
    const deleteResponse = await DELETE(request("DELETE"), context());
    expect(deleteResponse.status).toBe(401);
    expect(mocks.deactivateTccProjectMember).not.toHaveBeenCalled();
  });

  it.each([403, 404] as const)(
    "propaga %i de autorização",
    async (status) => {
      mocks.updateTccProjectMember.mockRejectedValueOnce(
        new TccProjectAccessError(status),
      );

      const response = await PATCH(
        request("PATCH", { papel: "REVISOR" }),
        context(),
      );

      expect(response.status).toBe(status);
    },
  );

  it("responde 400 para IDs ou payloads inválidos", async () => {
    const invalidProject = await PATCH(
      request("PATCH", { ativo: false }),
      context(""),
    );
    expect(invalidProject.status).toBe(400);

    const invalidMember = await PATCH(
      request("PATCH", { ativo: false }),
      context("project-a", ""),
    );
    expect(invalidMember.status).toBe(400);

    const invalidBody = await PATCH(
      request("PATCH", { ativo: false, extra: true }),
      context(),
    );
    expect(invalidBody.status).toBe(400);
    expect(mocks.updateTccProjectMember).not.toHaveBeenCalled();
  });

  it("atualiza o papel/status e retorna 200", async () => {
    const response = await PATCH(
      request("PATCH", { papel: "COAUTOR_EDITOR", ativo: true }),
      context(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "member-a",
      usuario: { id: "user-a", nome: "Pessoa A", email: "a@example.com" },
    });
    expect(mocks.updateTccProjectMember).toHaveBeenCalledWith(
      "owner-a",
      "project-a",
      "member-a",
      { papel: "COAUTOR_EDITOR", ativo: true },
    );
  });

  it("propaga 404 e 409 em alterações que não podem ser aplicadas", async () => {
    mocks.updateTccProjectMember.mockRejectedValueOnce(
      new TccApiError(404, "Membro não encontrado."),
    );
    const missing = await PATCH(
      request("PATCH", { ativo: false }),
      context(),
    );
    expect(missing.status).toBe(404);

    mocks.updateTccProjectMember.mockRejectedValueOnce(
      new TccApiError(409, "O projeto deve manter ao menos um proprietário ativo."),
    );
    const conflict = await PATCH(
      request("PATCH", { papel: "REVISOR" }),
      context(),
    );
    expect(conflict.status).toBe(409);
  });

  it("desativa logicamente e retorna 200", async () => {
    const response = await DELETE(request("DELETE"), context());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: "member-a", ativo: false });
    expect(mocks.deactivateTccProjectMember).toHaveBeenCalledWith(
      "owner-a",
      "project-a",
      "member-a",
    );
  });
});
