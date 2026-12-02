import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => {
  class UsuarioNaoAutenticadoError extends Error {
    constructor() {
      super("Usuário não autenticado.");
      this.name = "UsuarioNaoAutenticadoError";
    }
  }
  return {
    UsuarioNaoAutenticadoError,
    getUsuarioLogado: vi.fn(),
  };
});

vi.mock("../auth-utils", () => ({
  UsuarioNaoAutenticadoError: authMock.UsuarioNaoAutenticadoError,
  getUsuarioLogado: authMock.getUsuarioLogado,
}));

import * as modelRoutes from "@/app/api/tcc/models/route";
import * as modelItemRoutes from "@/app/api/tcc/models/[modelId]/route";
import * as versionRoutes from "@/app/api/tcc/models/[modelId]/versions/route";
import * as versionItemRoutes from "@/app/api/tcc/models/[modelId]/versions/[versionId]/route";
import * as transitionRoutes from "@/app/api/tcc/models/[modelId]/versions/[versionId]/transition/route";
import * as projectRoutes from "@/app/api/tcc/projects/route";
import * as projectItemRoutes from "@/app/api/tcc/projects/[projectId]/route";
import * as authorRoutes from "@/app/api/tcc/projects/[projectId]/authors/route";
import * as memberRoutes from "@/app/api/tcc/projects/[projectId]/members/route";
import * as sectionListRoutes from "@/app/api/tcc/projects/[projectId]/sections/route";
import * as fileListRoutes from "@/app/api/tcc/projects/[projectId]/files/route";
import * as readinessRoutes from "@/app/api/tcc/projects/[projectId]/readiness/route";
import * as projectTransitionRoutes from "@/app/api/tcc/projects/[projectId]/transitions/route";
import * as consolidatedRoutes from "@/app/api/tcc/projects/[projectId]/consolidated/route";
import * as exportRoutes from "@/app/api/tcc/projects/[projectId]/export/route";
import * as sectionRoutes from "@/app/api/tcc/sections/[sectionId]/route";
import * as sectionVersionRoutes from "@/app/api/tcc/sections/[sectionId]/versions/route";
import * as sectionVersionItemRoutes from "@/app/api/tcc/sections/[sectionId]/versions/[versionId]/route";
import * as sectionVersionRestoreRoutes from "@/app/api/tcc/sections/[sectionId]/versions/[versionId]/restore/route";
import * as sectionCommentRoutes from "@/app/api/tcc/sections/[sectionId]/comments/route";
import * as sectionCommentItemRoutes from "@/app/api/tcc/sections/[sectionId]/comments/[commentId]/route";
import * as fileRoutes from "@/app/api/tcc/files/[fileId]/route";
import { tccErrorResponse } from "./api";
import { TccApiError } from "./errors";

const routeContext = {
  params: { modelId: "model-a", versionId: "version-a", projectId: "project-a" },
};

function request(method: string, pathname: string): Request {
  return new Request(`http://localhost${pathname}`, {
    method,
    ...(method === "GET"
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
  });
}

const protectedHandlers: Array<[string, () => Promise<Response>]> = [
  [
    "GET /api/tcc/models",
    () => modelRoutes.GET(request("GET", "/api/tcc/models")),
  ],
  [
    "POST /api/tcc/models",
    () => modelRoutes.POST(request("POST", "/api/tcc/models")),
  ],
  [
    "GET /api/tcc/models/[modelId]",
    () => modelItemRoutes.GET(request("GET", "/api/tcc/models/model-a"), routeContext),
  ],
  [
    "PATCH /api/tcc/models/[modelId]",
    () => modelItemRoutes.PATCH(request("PATCH", "/api/tcc/models/model-a"), routeContext),
  ],
  [
    "GET /api/tcc/models/[modelId]/versions",
    () => versionRoutes.GET(request("GET", "/api/tcc/models/model-a/versions"), routeContext),
  ],
  [
    "POST /api/tcc/models/[modelId]/versions",
    () => versionRoutes.POST(request("POST", "/api/tcc/models/model-a/versions"), routeContext),
  ],
  [
    "GET /api/tcc/models/[modelId]/versions/[versionId]",
    () =>
      versionItemRoutes.GET(
        request("GET", "/api/tcc/models/model-a/versions/version-a"),
        routeContext,
      ),
  ],
  [
    "PATCH /api/tcc/models/[modelId]/versions/[versionId]",
    () =>
      versionItemRoutes.PATCH(
        request("PATCH", "/api/tcc/models/model-a/versions/version-a"),
        routeContext,
      ),
  ],
  [
    "POST /api/tcc/models/[modelId]/versions/[versionId]/transition",
    () =>
      transitionRoutes.POST(
        request(
          "POST",
          "/api/tcc/models/model-a/versions/version-a/transition",
        ),
        routeContext,
      ),
  ],
  [
    "GET /api/tcc/projects",
    () => projectRoutes.GET(),
  ],
  [
    "POST /api/tcc/projects",
    () => projectRoutes.POST(request("POST", "/api/tcc/projects")),
  ],
  [
    "GET /api/tcc/projects/[projectId]",
    () =>
      projectItemRoutes.GET(
        request("GET", "/api/tcc/projects/project-a"),
        routeContext,
      ),
  ],
  [
    "PATCH /api/tcc/projects/[projectId]",
    () =>
      projectItemRoutes.PATCH(
        request("PATCH", "/api/tcc/projects/project-a"),
        routeContext,
      ),
  ],
  [
    "PUT /api/tcc/projects/[projectId]/authors",
    () =>
      authorRoutes.PUT(
        request("PUT", "/api/tcc/projects/project-a/authors"),
        routeContext,
      ),
  ],
  [
    "GET /api/tcc/projects/[projectId]/members",
    () =>
      memberRoutes.GET(
        request("GET", "/api/tcc/projects/project-a/members"),
        routeContext,
      ),
  ],
  [
    "PUT /api/tcc/projects/[projectId]/members",
    () =>
      memberRoutes.PUT(
        request("PUT", "/api/tcc/projects/project-a/members"),
        routeContext,
      ),
  ],
  [
    "GET /api/tcc/projects/[projectId]/sections",
    () =>
      sectionListRoutes.GET(
        request("GET", "/api/tcc/projects/project-a/sections"),
        routeContext,
      ),
  ],
  [
    "GET /api/tcc/projects/[projectId]/files",
    () =>
      fileListRoutes.GET(
        request("GET", "/api/tcc/projects/project-a/files"),
        routeContext,
      ),
  ],
  [
    "GET /api/tcc/projects/[projectId]/readiness",
    () =>
      readinessRoutes.GET(
        request("GET", "/api/tcc/projects/project-a/readiness"),
        routeContext,
      ),
  ],
  [
      "GET /api/tcc/projects/[projectId]/consolidated",
      () =>
        consolidatedRoutes.GET(
          request("GET", "/api/tcc/projects/project-a/consolidated"),
          routeContext,
        ),
  ],
  [
      "GET /api/tcc/projects/[projectId]/export",
      () =>
        exportRoutes.GET(
          request("GET", "/api/tcc/projects/project-a/export"),
          routeContext,
        ),
  ],
  [
    "POST /api/tcc/projects/[projectId]/transitions",
    () =>
      projectTransitionRoutes.POST(
        request("POST", "/api/tcc/projects/project-a/transitions"),
        routeContext,
      ),
  ],
  [
    "POST /api/tcc/projects/[projectId]/files",
    () =>
      fileListRoutes.POST(
        request("POST", "/api/tcc/projects/project-a/files"),
        routeContext,
      ),
  ],
  [
    "GET /api/tcc/sections/[sectionId]",
    () =>
      sectionRoutes.GET(
        request("GET", "/api/tcc/sections/section-a"),
        { params: { sectionId: "section-a" } },
      ),
  ],
  [
    "PATCH /api/tcc/sections/[sectionId]",
    () =>
      sectionRoutes.PATCH(
        request("PATCH", "/api/tcc/sections/section-a"),
        { params: { sectionId: "section-a" } },
      ),
  ],
  [
    "GET /api/tcc/sections/[sectionId]/versions",
    () =>
      sectionVersionRoutes.GET(
        request("GET", "/api/tcc/sections/section-a/versions"),
        { params: { sectionId: "section-a" } },
      ),
  ],
  [
    "POST /api/tcc/sections/[sectionId]/versions",
    () =>
      sectionVersionRoutes.POST(
        request("POST", "/api/tcc/sections/section-a/versions"),
        { params: { sectionId: "section-a" } },
      ),
  ],
  [
    "GET /api/tcc/sections/[sectionId]/versions/[versionId]",
    () =>
      sectionVersionItemRoutes.GET(
        request("GET", "/api/tcc/sections/section-a/versions/version-a"),
        { params: { sectionId: "section-a", versionId: "version-a" } },
      ),
  ],
  [
    "POST /api/tcc/sections/[sectionId]/versions/[versionId]/restore",
    () =>
      sectionVersionRestoreRoutes.POST(
        request(
          "POST",
          "/api/tcc/sections/section-a/versions/version-a/restore",
        ),
        { params: { sectionId: "section-a", versionId: "version-a" } },
      ),
  ],
  [
    "GET /api/tcc/sections/[sectionId]/comments",
    () =>
      sectionCommentRoutes.GET(
        request("GET", "/api/tcc/sections/section-a/comments"),
        { params: { sectionId: "section-a" } },
      ),
  ],
  [
    "POST /api/tcc/sections/[sectionId]/comments",
    () =>
      sectionCommentRoutes.POST(
        request("POST", "/api/tcc/sections/section-a/comments"),
        { params: { sectionId: "section-a" } },
      ),
  ],
  [
    "PATCH /api/tcc/sections/[sectionId]/comments/[commentId]",
    () =>
      sectionCommentItemRoutes.PATCH(
        request("PATCH", "/api/tcc/sections/section-a/comments/comment-a"),
        { params: { sectionId: "section-a", commentId: "comment-a" } },
      ),
  ],
  [
    "DELETE /api/tcc/sections/[sectionId]/comments/[commentId]",
    () =>
      sectionCommentItemRoutes.DELETE(
        request("DELETE", "/api/tcc/sections/section-a/comments/comment-a"),
        { params: { sectionId: "section-a", commentId: "comment-a" } },
      ),
  ],
  [
    "GET /api/tcc/files/[fileId]",
    () =>
      fileRoutes.GET(
        request("GET", "/api/tcc/files/file-a"),
        { params: { fileId: "file-a" } },
      ),
  ],
];

describe("autenticação das rotas HTTP TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.getUsuarioLogado.mockRejectedValue(
      new authMock.UsuarioNaoAutenticadoError(),
    );
  });

  it.each(protectedHandlers)("%s responde 401 sem sessão", async (_name, invoke) => {
    const response = await invoke();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Não autorizado." });
  });
});

describe("validação da rota de transição de projetos TCC", () => {
  it("responde 400 para payload de transição inválido", async () => {
    authMock.getUsuarioLogado.mockResolvedValue("user-a");
    const response = await projectTransitionRoutes.POST(
      new Request(
        "http://localhost/api/tcc/projects/project-a/transitions",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ acao: "TRANSICAO_INVALIDA" }),
        },
      ),
      routeContext,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "Dados inválidos.",
      details: expect.any(Object),
    });
  });
});

describe("conflitos de revisão da API TCC", () => {
  it("responde 409 incluindo o estado atual da seção", async () => {
    const currentSection = { id: "section-a", revisaoAtual: 4 };
    const response = tccErrorResponse(
      new TccApiError(409, "A seção foi alterada por outra pessoa.", {
        estadoAtual: currentSection,
      }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "A seção foi alterada por outra pessoa.",
      estadoAtual: currentSection,
    });
  });
});
