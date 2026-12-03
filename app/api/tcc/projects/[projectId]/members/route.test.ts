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
    listManagedTccProjectMembers: vi.fn(),
    addTccProjectMember: vi.fn(),
  };
});

vi.mock("@/lib/auth-utils", () => ({
  UsuarioNaoAutenticadoError: mocks.UsuarioNaoAutenticadoError,
  getUsuarioLogado: mocks.getUsuarioLogado,
}));
vi.mock("@/lib/tcc/member-service", () => ({
  listManagedTccProjectMembers: mocks.listManagedTccProjectMembers,
  addTccProjectMember: mocks.addTccProjectMember,
}));

import { GET, POST } from "./route";
import { TccApiError } from "@/lib/tcc/errors";
import { TccProjectAccessError } from "@/lib/tcc/authorization";

function request(
  method: string,
  path: string | undefined = "/api/tcc/projects/project-a/members",
  body?: unknown,
): Request {
  return new Request(`http://localhost${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
}

function context(projectId = "project-a") {
  return { params: { projectId } };
}

describe("rotas de membros do projeto TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUsuarioLogado.mockResolvedValue("owner-a");
    mocks.listManagedTccProjectMembers.mockResolvedValue([]);
    mocks.addTccProjectMember.mockResolvedValue({
      id: "member-a",
      ativo: true,
      papel: "REVISOR",
      usuario: { id: "user-a", nome: "Pessoa A", email: "a@example.com" },
    });
  });

  it("responde 401 sem sessão", async () => {
    mocks.getUsuarioLogado.mockRejectedValueOnce(
      new mocks.UsuarioNaoAutenticadoError(),
    );

    const response = await GET(request("GET"), context());

    expect(response.status).toBe(401);
    expect(mocks.listManagedTccProjectMembers).not.toHaveBeenCalled();

    mocks.getUsuarioLogado.mockRejectedValueOnce(
      new mocks.UsuarioNaoAutenticadoError(),
    );
    const createResponse = await POST(
      request("POST", undefined, { usuarioId: "user-a", papel: "REVISOR" }),
      context(),
    );
    expect(createResponse.status).toBe(401);
    expect(mocks.addTccProjectMember).not.toHaveBeenCalled();
  });

  it.each([403, 404] as const)(
    "propaga %i de autorização para listagem",
    async (status) => {
      mocks.listManagedTccProjectMembers.mockRejectedValueOnce(
        new TccProjectAccessError(status),
      );

      const response = await GET(request("GET"), context());

      expect(response.status).toBe(status);
    },
  );

  it("valida parâmetros, query string e repetição de filtros com Zod", async () => {
    for (const [req, params] of [
      [request("GET"), context("")],
      [
        request("GET", "/api/tcc/projects/project-a/members?extra=1"),
        context(),
      ],
      [
        request(
          "GET",
          "/api/tcc/projects/project-a/members?incluirInativos=true&incluirInativos=false",
        ),
        context(),
      ],
    ] as const) {
      const response = await GET(req, params);
      expect(response.status).toBe(400);
    }
    expect(mocks.listManagedTccProjectMembers).not.toHaveBeenCalled();
  });

  it("lista membros ativos por padrão e permite incluir inativos", async () => {
    const response = await GET(request("GET"), context());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.listManagedTccProjectMembers).toHaveBeenCalledWith(
      "owner-a",
      "project-a",
      false,
    );

    await GET(
      request("GET", "/api/tcc/projects/project-a/members?incluirInativos=true"),
      context(),
    );
    expect(mocks.listManagedTccProjectMembers).toHaveBeenLastCalledWith(
      "owner-a",
      "project-a",
      true,
    );
  });

  it("responde 400 para payload inválido e 404/409 para conflitos de adição", async () => {
    const invalid = await POST(
      request("POST", undefined, {
        usuarioId: "user-a",
        papel: "REVISOR",
        extra: true,
      }),
      context(),
    );
    expect(invalid.status).toBe(400);

    mocks.addTccProjectMember.mockRejectedValueOnce(
      new TccApiError(404, "Usuário não encontrado."),
    );
    const missing = await POST(
      request("POST", undefined, { usuarioId: "missing", papel: "REVISOR" }),
      context(),
    );
    expect(missing.status).toBe(404);

    mocks.addTccProjectMember.mockRejectedValueOnce(
      new TccApiError(409, "O usuário já é membro ativo do projeto."),
    );
    const conflict = await POST(
      request("POST", undefined, { usuarioId: "user-a", papel: "REVISOR" }),
      context(),
    );
    expect(conflict.status).toBe(409);
  });

  it("cria membro e retorna 201 com dados públicos", async () => {
    const response = await POST(
      request("POST", undefined, {
        email: "a@example.com",
        papel: "REVISOR",
      }),
      context(),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      usuario: { id: "user-a", nome: "Pessoa A", email: "a@example.com" },
    });
    expect(mocks.addTccProjectMember).toHaveBeenCalledWith(
      "owner-a",
      "project-a",
      { email: "a@example.com", papel: "REVISOR" },
    );
  });
});
