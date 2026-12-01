import { randomUUID } from "node:crypto";
import { prisma } from "../prisma";
import { TccApiError } from "./errors";
import { assertTccProjectAccess } from "./project-access";
import {
  uploadTccFileInputSchema,
  uploadTccFileMetadataInputSchema,
} from "./api-schemas";
import { TCC_FILE_MAX_SIZE_BYTES } from "./file-config";
import {
  readTccFile,
  removeTccFile,
  writeTccFile,
} from "./file-storage";
import { isValidDocx } from "./docx-validation";

const IMAGE_SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    Buffer.from(bytes.subarray(0, 8)).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ),
  "image/jpeg": (bytes) =>
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff,
  "image/gif": (bytes) => {
    const header = Buffer.from(bytes.subarray(0, 6)).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  },
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "RIFF" &&
    Buffer.from(bytes.subarray(8, 12)).toString("ascii") === "WEBP",
};

const DOCUMENT_SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  "application/pdf": (bytes) =>
    Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (
    bytes,
  ) => isValidDocx(bytes),
  "text/plain": (bytes) => {
    const text = Buffer.from(bytes).toString("utf8");
    return !text.includes("\u0000") && !text.includes("\ufffd");
  },
};

type TccFileRecord = Awaited<
  ReturnType<typeof prisma.arquivoTcc.findUniqueOrThrow>
>;

export type TccFileMetadata = Omit<TccFileRecord, "chaveStorage" | "tamanhoBytes"> & {
  tamanhoBytes: number;
};

function publicMetadata(file: TccFileRecord): TccFileMetadata {
  const metadata = { ...file };
  Reflect.deleteProperty(metadata, "chaveStorage");
  Reflect.deleteProperty(metadata, "tamanhoBytes");
  return { ...metadata, tamanhoBytes: Number(file.tamanhoBytes) };
}

function safeOriginalName(name: string): string {
  const sanitized = name
    .replace(/[\\/\0-\x1f\x7f]/g, "_")
    .trim()
    .slice(0, 255);
  if (!sanitized) throw new TccApiError(400, "Nome de arquivo inválido.");
  return sanitized;
}

function validateFileContent(
  category: string,
  mimeType: string,
  bytes: Uint8Array,
): void {
  const normalizedMime = mimeType.toLowerCase();
  const imageSignature = IMAGE_SIGNATURES[normalizedMime];
  const documentSignature = DOCUMENT_SIGNATURES[normalizedMime];
  const signature =
    category === "IMAGEM_CONTEUDO"
      ? imageSignature
      : category === "REFERENCIA"
        ? imageSignature ?? documentSignature
        : documentSignature;
  if (!signature || !signature(bytes)) {
    throw new TccApiError(
      400,
      "O tipo ou conteúdo do arquivo não é permitido para esta categoria.",
    );
  }
}

export async function listTccProjectFiles(
  userId: string,
  projectId: string,
) {
  return prisma.$transaction(async (tx) => {
    await assertTccProjectAccess(tx, projectId, userId, "READ_PROJECT");
    const files = await tx.arquivoTcc.findMany({
      where: { projetoId: projectId },
      orderBy: [{ criadoEm: "desc" }, { id: "asc" }],
    });
    return files.map(publicMetadata);
  });
}

export async function uploadTccProjectFile(
  userId: string,
  projectId: string,
  metadataInput: unknown,
  file: {
    name: string;
    type: string;
    size: number;
    arrayBuffer(): Promise<ArrayBuffer>;
  },
) {
  await assertTccProjectAccess(
    prisma,
    projectId,
    userId,
    "EDIT_SECTIONS",
  );
  if (file.size < 1 || file.size > TCC_FILE_MAX_SIZE_BYTES) {
    throw new TccApiError(
      400,
      `O arquivo deve ter entre 1 byte e ${TCC_FILE_MAX_SIZE_BYTES} bytes.`,
    );
  }
  const fileMetadata = uploadTccFileMetadataInputSchema.parse(metadataInput);
  const metadata = uploadTccFileInputSchema.parse({
    ...(fileMetadata.secaoId === undefined
      ? {}
      : { secaoId: fileMetadata.secaoId }),
    categoria: fileMetadata.categoria,
    nomeOriginal: safeOriginalName(file.name),
    mimeType: file.type,
    tamanhoBytes: file.size,
  });
  if (metadata.tamanhoBytes !== file.size) {
    throw new TccApiError(400, "O tamanho informado para o arquivo é inválido.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (
    bytes.byteLength !== file.size ||
    bytes.byteLength > TCC_FILE_MAX_SIZE_BYTES
  ) {
    throw new TccApiError(400, "O conteúdo do arquivo não corresponde ao tamanho informado.");
  }
  validateFileContent(metadata.categoria, metadata.mimeType, bytes);

  const storageKey = randomUUID();
  let stored = false;
  try {
    const created = await prisma.$transaction(async (tx) => {
      await assertTccProjectAccess(tx, projectId, userId, "EDIT_SECTIONS");
      if (metadata.secaoId) {
        const section = await tx.secaoTcc.findFirst({
          where: { id: metadata.secaoId, projetoId: projectId },
          select: { id: true },
        });
        if (!section) throw new TccApiError(404, "Seção não encontrada.");
      }
      await writeTccFile(storageKey, bytes);
      stored = true;
      const fileRecord = await tx.arquivoTcc.create({
        data: {
          projetoId: projectId,
          secaoId: metadata.secaoId ?? null,
          nomeOriginal: metadata.nomeOriginal,
          mimeType: metadata.mimeType.toLowerCase(),
          tamanhoBytes: BigInt(metadata.tamanhoBytes),
          chaveStorage: storageKey,
          categoria: metadata.categoria,
          enviadoPorId: userId,
        },
      });
      return publicMetadata(fileRecord);
    });
    return created;
  } catch (error) {
    if (stored) {
      try {
        await removeTccFile(storageKey);
      } catch (cleanupError) {
        console.error("[api:tcc] falha ao limpar arquivo após erro:", cleanupError);
      }
    }
    throw error;
  }
}

export async function getTccProjectFile(
  userId: string,
  fileId: string,
): Promise<{ metadata: TccFileMetadata; content: Buffer }> {
  const file = await prisma.arquivoTcc.findUnique({ where: { id: fileId } });
  if (!file) throw new TccApiError(404, "Arquivo não encontrado.");
  await assertTccProjectAccess(
    prisma,
    file.projetoId,
    userId,
    "READ_PROJECT",
  );
  return {
    metadata: publicMetadata(file),
    content: await readTccFile(file.chaveStorage),
  };
}
