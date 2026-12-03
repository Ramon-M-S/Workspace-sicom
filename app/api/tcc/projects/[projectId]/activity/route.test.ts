import { beforeEach, describe, expect, it, vi } from "vitest";

const routeMocks = vi.hoisted(() => {
  class UsuarioNaoAutenticadoError extends Error {
    constructor() {
      super("Usuário não autenticado.");
      this.name = "UsuarioNaoAutenticadoError";
    }
  }
  return {
    UsuarioNaoAutenticadoError,
    getUsuarioLogado: vi.fn(),
    getTccProjectActivity: vi.fn(),
  };
});

vi.mock("@/lib/auth-utils", () => ({
  UsuarioNaoAutenticadoError: routeMocks.UsuarioNaoAutenticadoError,
  getUsuarioLogado: routeMocks.getUsuarioLogado,
}));
vi.mock("@/lib/tcc/audit-service", () => ({
  getTccProjectActivity: routeMocks.getTccProjectActivity,
}));

import { GET } from "./route";
import { TccProjectAccessError } from "@/lib/tcc/authorization";

function request(query = "") {
  return new Request(
    `http://localhost/api/tcc/projects/project-a/activity${query}`,
  );
}

function context(projectId = "project-a") {
  return { params: { projectId } };
}

describe("GET /api/tcc/projects/[projectId]/activity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    routeMocks.getUsuarioLogado.mockResolvedValue("user-a");
    routeMocks.getTccProjectActivity.mockResolvedValue({
      items: [
        {
          id: "project:created:project-a",
          type: "PROJETO_CRIADO",
          occurredAt: "2026-01-01T00:00:00.000Z",
          actor: null,
          summary: "Projeto criado",
          sections: [],
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      filters: { type: null, authorId: null, sectionId: null },
    });
  });

  it("responde 401 sem sessão", async () => {
    routeMocks.getUsuarioLogado.mockRejectedValueOnce(
      new routeMocks.UsuarioNaoAutenticadoError(),
    );

    const response = await GET(request(), context());

    expect(response.status).toBe(401);
    expect(routeMocks.getTccProjectActivity).not.toHaveBeenCalled();
  });

  it.each([404, 403] as const)("propaga status %i de autorização", async (status) => {
    routeMocks.getTccProjectActivity.mockRejectedValueOnce(
      new TccProjectAccessError(status),
    );

    const response = await GET(request(), context());

    expect(response.status).toBe(status);
  });

  it.each([
    ["?type=DESCONHECIDO", "tipo inválido"],
    ["?page=0", "página inválida"],
    ["?unexpected=true", "parâmetro não permitido"],
    ["?page=1&page=2", "parâmetro repetido"],
  ])("responde 400 para %s (%s)", async (query) => {
    const response = await GET(request(query), context());

    expect(response.status).toBe(400);
    expect(routeMocks.getTccProjectActivity).not.toHaveBeenCalled();
  });

  it("valida o identificador do projeto", async () => {
    const response = await GET(request(), context(""));

    expect(response.status).toBe(400);
    expect(routeMocks.getTccProjectActivity).not.toHaveBeenCalled();
  });

  it("retorna atividade paginada com filtros e sem cache", async () => {
    routeMocks.getTccProjectActivity.mockResolvedValueOnce({
      items: [],
      pagination: { page: 2, pageSize: 10, total: 0, totalPages: 0 },
      filters: {
        type: "PROJETO_CRIADO",
        authorId: null,
        sectionId: null,
      },
    });
    const response = await GET(
      request("?type=PROJETO_CRIADO&page=2&pageSize=10"),
      context(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      items: [],
      pagination: { page: 2, pageSize: 10, total: 0, totalPages: 0 },
      filters: { type: "PROJETO_CRIADO", authorId: null, sectionId: null },
    });
    expect(routeMocks.getTccProjectActivity).toHaveBeenCalledWith(
      "user-a",
      "project-a",
      {
        type: "PROJETO_CRIADO",
        page: 2,
        pageSize: 10,
      },
    );
  });
});
