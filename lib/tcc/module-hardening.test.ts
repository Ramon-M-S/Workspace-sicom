import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../generated/prisma/client";
import { ZodError } from "zod";
import { parseResourceId, tccErrorResponse } from "./api";
import { TccApiError } from "./errors";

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

function productionTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return productionTypeScriptFiles(path);
    if (!/\.(?:ts|tsx)$/.test(entry.name) || /\.test\./.test(entry.name)) {
      return [];
    }
    return [path];
  });
}

describe("endurecimento dos contratos do módulo TCC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("não contém execução dinâmica nem regras IFMA/ABNT no código de produção", () => {
    const roots = ["lib/tcc", "app/api/tcc"].map((path) =>
      resolve(process.cwd(), path),
    );
    const sourceFiles = roots.flatMap(productionTypeScriptFiles);
    const forbiddenPatterns = [
      [/\beval\s*\(/, "eval"],
      [/\bnew\s+Function\s*\(/, "new Function"],
      [/\b(?:IFMA|ABNT)\b/i, "regra institucional"],
    ] as const;
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const source = readFileSync(file, "utf8");
      for (const [pattern, description] of forbiddenPatterns) {
        if (pattern.test(source)) {
          violations.push(`${relative(process.cwd(), file)}: ${description}`);
        }
      }
    }

    expect(sourceFiles.length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });

  it.each([
    [400, "Entrada inválida."],
    [403, "Acesso negado."],
    [404, "Recurso não encontrado."],
    [409, "Conflito."],
    [413, "Corpo muito grande."],
  ] as const)("preserva status e mensagem do TccApiError %i", async (status, message) => {
    const response = tccErrorResponse(new TccApiError(status, message));

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: message });
  });

  it("responde 409 para conflitos de serialização Prisma não tratados no serviço", async () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Serialization conflict",
      { code: "P2034", clientVersion: "test" },
    );
    const response = tccErrorResponse(error);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "A operação foi alterada simultaneamente. Tente novamente.",
    });
  });

  it("trata IDs de recurso inválidos como erro de entrada", () => {
    expect(() => parseResourceId("")).toThrow(ZodError);
    expect(() => parseResourceId("x".repeat(129))).toThrow(ZodError);

    const response = tccErrorResponse(new ZodError([]));
    expect(response.status).toBe(400);
  });
});
