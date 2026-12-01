import {
  chmod,
  mkdir,
  readFile,
  realpath,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

function isWithinDirectory(directory: string, candidate: string): boolean {
  const relative = path.relative(directory, candidate);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

export function resolveTccFileStorageRoot(
  configuredPath = process.env.TCC_FILE_STORAGE_PATH,
  workingDirectory = process.cwd(),
): string {
  if (configuredPath !== undefined && configuredPath.trim().length === 0) {
    throw new TypeError("TCC_FILE_STORAGE_PATH não pode ser vazio.");
  }
  const root = path.resolve(
    workingDirectory,
    configuredPath?.trim() ?? path.join(".data", "tcc-files"),
  );
  const publicRoot = path.resolve(workingDirectory, "public");
  if (
    root === path.parse(root).root ||
    root === path.resolve(workingDirectory) ||
    isWithinDirectory(publicRoot, root)
  ) {
    throw new TypeError(
      "TCC_FILE_STORAGE_PATH deve apontar para um diretório privado fora de public/.",
    );
  }
  if (
    isWithinDirectory(root, workingDirectory) ||
    isWithinDirectory(root, publicRoot) ||
    root === path.resolve(tmpdir())
  ) {
    throw new TypeError(
      "TCC_FILE_STORAGE_PATH não pode apontar para um diretório compartilhado ou ancestral do projeto.",
    );
  }
  return root;
}

const STORAGE_ROOT = resolveTccFileStorageRoot();

function validateStorageKey(key: string): void {
  if (!/^[0-9a-f-]{36}$/i.test(key)) {
    throw new TypeError("Chave de arquivo inválida.");
  }
}

function getStoragePath(root: string, key: string): string {
  validateStorageKey(key);
  const resolvedPath = path.resolve(root, key);
  if (path.dirname(resolvedPath) !== root) {
    throw new TypeError("Caminho de arquivo inválido.");
  }
  return resolvedPath;
}

export async function assertTccStorageRootPrivate(
  configuredRoot: string,
  configuredPublicRoot: string,
): Promise<string> {
  await mkdir(configuredRoot, { recursive: true, mode: 0o700 });
  const [storageRoot, publicRoot, tempRoot, storageInfo] = await Promise.all([
    realpath(configuredRoot),
    realpath(configuredPublicRoot),
    realpath(tmpdir()),
    stat(configuredRoot),
  ]);
  if (
    !storageInfo.isDirectory() ||
    isWithinDirectory(publicRoot, storageRoot) ||
    isWithinDirectory(storageRoot, publicRoot) ||
    storageRoot === tempRoot
  ) {
    throw new TypeError(
      "O diretório configurado para arquivos TCC não é privado.",
    );
  }
  await chmod(storageRoot, 0o700);
  return storageRoot;
}

async function getPrivateStorageRoot(): Promise<string> {
  return assertTccStorageRootPrivate(
    STORAGE_ROOT,
    path.join(process.cwd(), "public"),
  );
}

export async function writeTccFile(
  key: string,
  content: Uint8Array,
): Promise<void> {
  const root = await getPrivateStorageRoot();
  const filePath = getStoragePath(root, key);
  await writeFile(filePath, content, { flag: "wx", mode: 0o600 });
}

export async function readTccFile(key: string): Promise<Buffer> {
  validateStorageKey(key);
  const root = await getPrivateStorageRoot();
  return readFile(getStoragePath(root, key));
}

export async function removeTccFile(key: string): Promise<void> {
  validateStorageKey(key);
  try {
    const root = await getPrivateStorageRoot();
    await unlink(getStoragePath(root, key));
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return;
    }
    throw error;
  }
}
