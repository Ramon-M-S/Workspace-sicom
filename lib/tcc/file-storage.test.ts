import { mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertTccStorageRootPrivate,
  readTccFile,
  resolveTccFileStorageRoot,
} from "./file-storage";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe("storage privado de arquivos TCC", () => {
  it("rejeita paths públicos, vazios e a raiz do projeto", () => {
    const root = path.resolve("/workspace");
    expect(() =>
      resolveTccFileStorageRoot("public/uploads", root),
    ).toThrow(/fora de public/);
    expect(() => resolveTccFileStorageRoot("", root)).toThrow(/não pode ser vazio/);
    expect(() => resolveTccFileStorageRoot(root, root)).toThrow(/fora de public/);
    expect(() =>
      resolveTccFileStorageRoot("..", path.join(root, "project")),
    ).toThrow(/ancestral do projeto/);
    expect(() => resolveTccFileStorageRoot(os.tmpdir(), root)).toThrow(
      /diretório compartilhado/,
    );
    expect(resolveTccFileStorageRoot(undefined, root)).toBe(
      path.join(root, ".data", "tcc-files"),
    );
  });

  it("rejeita storage configurado por symlink para public/", async () => {
    const temporaryRoot = await mkdtemp(
      path.join(os.tmpdir(), "prumo-tcc-storage-"),
    );
    temporaryDirectories.push(temporaryRoot);
    const publicRoot = path.join(temporaryRoot, "public");
    const storageAlias = path.join(temporaryRoot, "private-alias");
    await mkdir(publicRoot);
    await symlink(publicRoot, storageAlias, "dir");

    await expect(
      assertTccStorageRootPrivate(storageAlias, publicRoot),
    ).rejects.toThrow(/não é privado/);

    const projectRoot = path.join(temporaryRoot, "project");
    const projectPublicRoot = path.join(projectRoot, "public");
    const projectAlias = path.join(temporaryRoot, "project-alias");
    await mkdir(projectPublicRoot, { recursive: true });
    await symlink(projectRoot, projectAlias, "dir");
    await expect(
      assertTccStorageRootPrivate(projectAlias, projectPublicRoot),
    ).rejects.toThrow(/não é privado/);
  });

  it("rejeita chaves de storage com path traversal antes de acessar o disco", async () => {
    await expect(readTccFile("../../secrets.txt")).rejects.toThrow(
      /Chave de arquivo inválida/,
    );
  });
});
