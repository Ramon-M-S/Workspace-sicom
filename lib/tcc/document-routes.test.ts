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
    assembleTccDocument: vi.fn(),
    exportTccDocument: vi.fn(),
  };
});

vi.mock("../auth-utils", () => ({
  UsuarioNaoAutenticadoError: routeMocks.UsuarioNaoAutenticadoError,
  getUsuarioLogado: routeMocks.getUsuarioLogado,
}));
vi.mock("@/lib/tcc/document-assembler", () => ({
  assembleTccDocument: routeMocks.assembleTccDocument,
}));
vi.mock("@/lib/tcc/document-exporter", () => ({
  exportTccDocument: routeMocks.exportTccDocument,
}));

import * as consolidatedRoutes from "@/app/api/tcc/projects/[projectId]/consolidated/route";
import * as exportRoutes from "@/app/api/tcc/projects/[projectId]/export/route";
import { TccApiError } from "./errors";

const context = { params: { projectId: "projeto-1" } };

describe("rotas de consolidação e exportação TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    routeMocks.getUsuarioLogado.mockResolvedValue("membro-1");
    routeMocks.assembleTccDocument.mockResolvedValue({
      project: { title: "../../Relatório\nTCC" },
    });
    routeMocks.exportTccDocument.mockReturnValue({
      body: Buffer.from("conteudo"),
      contentType: "text/markdown; charset=utf-8",
      extension: "md",
    });
  });

  it("rejeita parâmetros de consulta desconhecidos na rota consolidada", async () => {
    const response = await consolidatedRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/consolidated?formato=md",
      ),
      context,
    );

    expect(response.status).toBe(400);
    expect(routeMocks.assembleTccDocument).not.toHaveBeenCalled();
  });

  it("rejeita modo inválido na rota consolidada", async () => {
    const response = await consolidatedRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/consolidated?mode=invalido",
      ),
      context,
    );

    expect(response.status).toBe(400);
    expect(routeMocks.assembleTccDocument).not.toHaveBeenCalled();
  });

  it("usa draft por padrão e encaminha official quando solicitado", async () => {
    const draftResponse = await consolidatedRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/consolidated",
      ),
      context,
    );
    const officialResponse = await consolidatedRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/consolidated?mode=official",
      ),
      context,
    );

    expect(draftResponse.status).toBe(200);
    expect(officialResponse.status).toBe(200);
    expect(routeMocks.assembleTccDocument).toHaveBeenNthCalledWith(
      1,
      "membro-1",
      "projeto-1",
      "draft",
    );
    expect(routeMocks.assembleTccDocument).toHaveBeenNthCalledWith(
      2,
      "membro-1",
      "projeto-1",
      "official",
    );
  });

  it.each([
    ["não aprovado", "A exportação oficial exige que o projeto esteja aprovado."],
    ["com pendências", "A exportação oficial está bloqueada por pendências."],
  ])(
    "propaga 409 no modo official quando o projeto está %s",
    async (_reason, message) => {
      routeMocks.assembleTccDocument.mockRejectedValueOnce(
        new TccApiError(409, message),
      );

      const response = await consolidatedRoutes.GET(
        new Request(
          "http://localhost/api/tcc/projects/projeto-1/consolidated?mode=official",
        ),
        context,
      );

      expect(response.status).toBe(409);
      expect(routeMocks.assembleTccDocument).toHaveBeenCalledWith(
        "membro-1",
        "projeto-1",
        "official",
      );
    },
  );

  it("rejeita formato inválido e parâmetros repetidos na rota de exportação", async () => {
    const invalidFormat = await exportRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/export?format=pdf",
      ),
      context,
    );
    const repeatedMode = await exportRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/export?mode=draft&mode=official",
      ),
      context,
    );

    expect(invalidFormat.status).toBe(400);
    expect(repeatedMode.status).toBe(400);
    expect(routeMocks.assembleTccDocument).not.toHaveBeenCalled();
  });

  it("rejeita identificador de projeto inválido com HTTP 400", async () => {
    const response = await exportRoutes.GET(
      new Request("http://localhost/api/tcc/projects//export?format=json"),
      { params: { projectId: "" } },
    );

    expect(response.status).toBe(400);
    expect(routeMocks.assembleTccDocument).not.toHaveBeenCalled();
  });

  it("sanitiza o nome e define cabeçalhos seguros para download", async () => {
    const response = await exportRoutes.GET(
      new Request(
        "http://localhost/api/tcc/projects/projeto-1/export?format=md&mode=draft",
      ),
      context,
    );
    const disposition = response.headers.get("content-disposition") ?? "";

    expect(response.status).toBe(200);
    expect(disposition).toContain("attachment;");
    expect(disposition).not.toContain("../");
    expect(disposition).not.toContain("\n");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(routeMocks.assembleTccDocument).toHaveBeenCalledWith(
      "membro-1",
      "projeto-1",
      "draft",
    );
  });
});
