import { beforeEach, describe, expect, it, vi } from "vitest";

const routeMocks = vi.hoisted(() => {
  class TccApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
    }
  }
  const authorizeTccProject = vi.fn();
  const uploadTccProjectFile = vi.fn();
  return {
    TccApiError,
    authorizeTccProject,
    uploadTccProjectFile,
    listTccProjectFiles: vi.fn(),
    runTccApi: async (handler: (userId: string) => Promise<Response>) => {
      try {
        return await handler("user-a");
      } catch (error) {
        const status =
          typeof error === "object" &&
          error !== null &&
          "status" in error &&
          typeof error.status === "number"
            ? error.status
            : 500;
        return Response.json(
          { message: error instanceof Error ? error.message : "Erro interno." },
          { status },
        );
      }
    },
  };
});

vi.mock("@/lib/tcc/api", () => ({
  authorizeTccProject: routeMocks.authorizeTccProject,
  parseResourceId: (id: string) => id,
  runTccApi: routeMocks.runTccApi,
  TccApiError: routeMocks.TccApiError,
}));
vi.mock("@/lib/tcc/file-config", () => ({
  MAX_TCC_MULTIPART_OVERHEAD_BYTES: 2,
  TCC_FILE_MAX_SIZE_BYTES: 5,
}));
vi.mock("@/lib/tcc/file-service", () => ({
  listTccProjectFiles: routeMocks.listTccProjectFiles,
  uploadTccProjectFile: routeMocks.uploadTccProjectFile,
}));

import { POST } from "./route";

function requestWithBody(body: ReadableStream<Uint8Array>): Request {
  return {
    url: "http://localhost/api/tcc/projects/project-a/files",
    headers: new Headers({
      "content-type": "multipart/form-data; boundary=test-boundary",
    }),
    body,
  } as Request;
}

function context() {
  return { params: { projectId: "project-a" } };
}

describe("POST /api/tcc/projects/[projectId]/files", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    routeMocks.authorizeTccProject.mockResolvedValue(undefined);
  });

  it("cancela o stream acima do limite real mesmo sem Content-Length", async () => {
    let pulls = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls += 1;
          controller.enqueue(new Uint8Array(4));
        },
        cancel() {
          cancelled = true;
        },
      },
      { highWaterMark: 0 },
    );

    const response = await POST(requestWithBody(body), context());

    expect(response.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(pulls).toBe(2);
    expect(routeMocks.uploadTccProjectFile).not.toHaveBeenCalled();
  });

  it("autoriza o projeto antes de ler o corpo do upload", async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>(
      {
        pull() {
          pulls += 1;
        },
      },
      { highWaterMark: 0 },
    );
    routeMocks.authorizeTccProject.mockRejectedValueOnce(
      new routeMocks.TccApiError(404, "Projeto não encontrado."),
    );

    const response = await POST(requestWithBody(body), context());

    expect(response.status).toBe(404);
    expect(pulls).toBe(0);
    expect(routeMocks.uploadTccProjectFile).not.toHaveBeenCalled();
  });
});
