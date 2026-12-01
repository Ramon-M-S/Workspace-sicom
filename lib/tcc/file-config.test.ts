import { describe, expect, it } from "vitest";
import {
  DEFAULT_TCC_FILE_MAX_SIZE_BYTES,
  MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES,
  parseTccFileMaxSize,
} from "./file-config";

describe("configuração do limite de arquivos TCC", () => {
  it("usa o padrão e aceita limites inteiros até o teto suportado", () => {
    expect(parseTccFileMaxSize(undefined)).toBe(
      DEFAULT_TCC_FILE_MAX_SIZE_BYTES,
    );
    expect(parseTccFileMaxSize("1048576")).toBe(1_048_576);
    expect(parseTccFileMaxSize(String(MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES))).toBe(
      MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES,
    );
  });

  it("rejeita valores inválidos ou acima do teto suportado", () => {
    for (const value of ["", "0", "-1", "1.5", "1e6", "NaN"]) {
      expect(() => parseTccFileMaxSize(value)).toThrow(TypeError);
    }
    expect(() =>
      parseTccFileMaxSize(String(MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES + 1)),
    ).toThrow(/não pode exceder/);
  });
});
