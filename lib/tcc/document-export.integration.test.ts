import "dotenv/config";

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { accessSync, constants } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { isValidDocx } from "./docx-validation";
import { assembleTccDocument } from "./document-assembler";
import { exportTccDocument } from "./document-exporter";
import { toPrismaJsonObject } from "./prisma-json";
import { prisma } from "../prisma";
import { transitionTccProject } from "./workflow-service";

const execFileAsync = promisify(execFile);
const soffice = findExecutable("soffice");
const pdftotext = findExecutable("pdftotext");

let postgresAvailable = false;

const created = {
  projectIds: [] as string[],
  modelVersionIds: [] as string[],
  modelIds: [] as string[],
  userIds: [] as string[],
};

function extractZipXmlEntries(archive: Buffer): Map<string, string> {
  const xmlEntries = new Map<string, string>();
  const localFileHeaderSignature = 0x04034b50;
  let offset = 0;

  while (
    offset + 4 <= archive.length &&
    archive.readUInt32LE(offset) === localFileHeaderSignature
  ) {
    if (offset + 30 > archive.length) {
      throw new Error("Cabeçalho local ZIP incompleto no DOCX.");
    }

    const compressionMethod = archive.readUInt16LE(offset + 8);
    const compressedSize = archive.readUInt32LE(offset + 18);
    const fileNameLength = archive.readUInt16LE(offset + 26);
    const extraFieldLength = archive.readUInt16LE(offset + 28);
    const fileNameStart = offset + 30;
    const contentStart = fileNameStart + fileNameLength + extraFieldLength;
    const contentEnd = contentStart + compressedSize;
    if (contentEnd > archive.length) {
      throw new Error("Entrada ZIP incompleta no DOCX.");
    }

    const fileName = archive
      .subarray(fileNameStart, fileNameStart + fileNameLength)
      .toString("utf8");
    const compressedContent = archive.subarray(contentStart, contentEnd);
    const content =
      compressionMethod === 8
        ? inflateRawSync(compressedContent)
        : compressionMethod === 0
          ? compressedContent
          : (() => {
              throw new Error(
                `Método de compressão ZIP não suportado: ${compressionMethod}.`,
              );
            })();

    if (fileName.endsWith(".xml")) {
      xmlEntries.set(fileName, content.toString("utf8"));
    }
    offset = contentEnd;
  }

  if (!xmlEntries.has("word/document.xml")) {
    throw new Error("O DOCX não contém word/document.xml.");
  }
  return xmlEntries;
}

function findExecutable(command: string): string | null {
  for (const directory of (process.env.PATH ?? "").split(delimiter)) {
    if (!directory) continue;
    const candidate = join(directory, command);
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error.code === "ENOENT" || error.code === "EACCES")
      ) {
        continue;
      }
      throw error;
    }
  }
  return null;
}

async function isPostgresAvailable(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P1001"
    ) {
      console.info(
        "[tcc7.integration] PostgreSQL indisponível; testes de integração ignorados.",
      );
      return false;
    }
    throw error;
  }
}

function integrationTest(name: string, run: () => Promise<void>) {
  it(name, async ({ skip }) => {
    if (!postgresAvailable) skip();
    await run();
  });
}

function createSnapshot(prefix: string) {
  return {
    schemaVersion: 1,
    modelId: `${prefix}-model`,
    name: `${prefix} modelo de integração`,
    version: 1,
    status: "PUBLICADA",
    formatting: {
      page: { size: "custom", orientation: "portrait" },
      marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
      typography: {
        fontFamily: "Sans",
        bodySizePt: 11,
        lineHeight: 1.4,
        sizes: {},
      },
      alignment: "left",
      spacing: {},
      numbering: { enabled: false, style: "none", startAt: 1 },
      pagination: {
        enabled: false,
        position: "bottom",
        includeFirstPage: false,
      },
      styles: {},
    },
    sections: [
      {
        key: "introducao",
        title: "Introdução",
        category: "texto",
        mode: "manual",
        required: true,
        completion: { minimumTextCharacters: 12, minimumFileReferences: 1 },
        numbered: true,
        order: 1,
        subsections: [],
      },
    ],
    automaticElements: [],
  };
}

async function createUser(prefix: string, label: string) {
  const id = `${prefix}-${label}`;
  created.userIds.push(id);
  return prisma.usuario.create({
    data: {
      id,
      nome: `${label} integração`,
      email: `${id}@integration.invalid`,
      senhaHash: "integration-only-placeholder",
    },
  });
}

async function createFixture() {
  const prefix = `tcc7-it-${randomUUID()}`;
  const modelId = `${prefix}-model`;
  const modelVersionId = `${prefix}-model-version`;
  const projectId = `${prefix}-project`;
  const sectionId = `${prefix}-section`;
  const fileId = `${prefix}-file`;
  const storageKey = `${prefix}/private/object-key`;
  created.projectIds.push(projectId);
  created.modelIds.push(modelId);
  created.modelVersionIds.push(modelVersionId);

  const owner = await createUser(prefix, "owner");
  const reviewer = await createUser(prefix, "reviewer");
  const snapshot = createSnapshot(prefix);
  const documentContent = {
    schemaVersion: 1,
    documentId: `${prefix}-document`,
    blocks: [
      {
        type: "paragraph",
        blockId: randomUUID(),
        content: [
          {
            type: "text",
            blockId: randomUUID(),
            text: "Conteudo real PostgreSQL Prumo para validacao.",
          },
        ],
      },
      {
        type: "attachment",
        blockId: randomUUID(),
        fileId,
        displayName: "anexo-integracao.pdf",
      },
    ],
  };

  await prisma.modeloInstitucional.create({
    data: { id: modelId, nome: `${prefix} modelo` },
  });
  await prisma.versaoModeloInstitucional.create({
    data: {
      id: modelVersionId,
      modeloInstitucionalId: modelId,
      numeroVersao: 1,
      status: "PUBLICADA",
      definicaoJson: toPrismaJsonObject(snapshot),
      publicadoEm: new Date(),
    },
  });
  await prisma.projetoTcc.create({
    data: {
      id: projectId,
      versaoModeloId: modelVersionId,
      snapshotModeloJson: toPrismaJsonObject(snapshot),
      titulo: `${prefix} Projeto Integrado`,
      instituicao: "Prumo",
      anoConclusao: 2026,
    },
  });
  await prisma.membroProjetoTcc.createMany({
    data: [
      { projetoId: projectId, usuarioId: owner.id, papel: "PROPRIETARIO" },
      { projetoId: projectId, usuarioId: reviewer.id, papel: "REVISOR" },
    ],
  });
  await prisma.autorTcc.create({
    data: {
      projetoId: projectId,
      ordem: 1,
      nome: "Autoria de integração",
      email: owner.email,
    },
  });
  await prisma.secaoTcc.create({
    data: {
      id: sectionId,
      projetoId: projectId,
      ordem: 1,
      titulo: "Introdução",
      categoria: "texto",
      status: "CONCLUIDA",
      concluida: true,
      conteudoJson: toPrismaJsonObject(documentContent),
    },
  });
  await prisma.arquivoTcc.create({
    data: {
      id: fileId,
      projetoId: projectId,
      secaoId: sectionId,
      nomeOriginal: "anexo-integracao.pdf",
      mimeType: "application/pdf",
      tamanhoBytes: BigInt(128),
      chaveStorage: storageKey,
      categoria: "ANEXO_GERAL",
      enviadoPorId: owner.id,
    },
  });

  return {
    prefix,
    projectId,
    sectionId,
    ownerId: owner.id,
    reviewerId: reviewer.id,
    fileId,
    storageKey,
  };
}

async function approveProject(fixture: Awaited<ReturnType<typeof createFixture>>) {
  await transitionTccProject(fixture.ownerId, fixture.projectId, {
    acao: "SUBMETER_PARA_REVISAO",
  });
  await transitionTccProject(fixture.reviewerId, fixture.projectId, {
    acao: "APROVAR",
  });
}

async function removeFixtureRecords() {
  await prisma.projetoTcc.deleteMany({
    where: { id: { in: created.projectIds } },
  });
  await prisma.versaoModeloInstitucional.deleteMany({
    where: { id: { in: created.modelVersionIds } },
  });
  await prisma.modeloInstitucional.deleteMany({
    where: { id: { in: created.modelIds } },
  });
  await prisma.usuario.deleteMany({ where: { id: { in: created.userIds } } });
  created.projectIds.length = 0;
  created.modelVersionIds.length = 0;
  created.modelIds.length = 0;
  created.userIds.length = 0;
}

describe("consolidação e exportação TCC com PostgreSQL real", () => {
  beforeAll(async () => {
    postgresAvailable = await isPostgresAvailable();
  });

  afterEach(async () => {
    if (postgresAvailable) await removeFixtureRecords();
  });

  afterAll(async () => {
    try {
      if (postgresAvailable) await removeFixtureRecords();
    } finally {
      await prisma.$disconnect();
    }
  });

  integrationTest(
    "consolida draft/official e exporta JSON, Markdown e DOCX sem dados de storage",
    async () => {
      const fixture = await createFixture();
      await approveProject(fixture);

      const draft = await assembleTccDocument(
        fixture.ownerId,
        fixture.projectId,
        "draft",
      );
      const official = await assembleTccDocument(
        fixture.ownerId,
        fixture.projectId,
        "official",
      );
      expect(draft.readiness.apto).toBe(true);
      expect(official.workflow.state).toBe("APROVADO");
      expect(official.sections[0].attachmentIds).toContain(fixture.fileId);
      expect(official.files).toEqual([
        expect.objectContaining({
          id: fixture.fileId,
          nomeOriginal: "anexo-integracao.pdf",
        }),
      ]);
      expect(JSON.stringify(official)).not.toContain(fixture.storageKey);

      const json = exportTccDocument(official, "json");
      const markdown = exportTccDocument(official, "md");
      const docx = exportTccDocument(official, "docx");
      expect(JSON.parse(json.body.toString("utf8")).workflow.state).toBe(
        "APROVADO",
      );
      expect(json.body.toString("utf8")).not.toContain(fixture.storageKey);
      expect(markdown.body.toString("utf8")).toContain("anexo-integracao.pdf");
      expect(markdown.body.toString("utf8")).not.toContain(fixture.storageKey);
      expect(isValidDocx(docx.body)).toBe(true);
      const docxXml = Array.from(extractZipXmlEntries(docx.body).values()).join(
        "\n",
      );
      expect(docxXml).not.toContain("chaveStorage");
      expect(docxXml).not.toContain("storageKey");
      expect(docxXml).not.toContain(fixture.storageKey);
    },
  );

  integrationTest(
    "bloqueia official com 409 antes da aprovação e diante de pendência persistida",
    async () => {
      const fixture = await createFixture();

      await expect(
        assembleTccDocument(
          fixture.ownerId,
          fixture.projectId,
          "official",
        ),
      ).rejects.toMatchObject({ status: 409 });

      await approveProject(fixture);
      await prisma.comentarioSecaoTcc.create({
        data: {
          secaoId: fixture.sectionId,
          escopo: "GERAL",
          conteudo: "Pendência de revisão persistida para o teste.",
          autorUsuarioId: fixture.reviewerId,
        },
      });

      await expect(
        assembleTccDocument(
          fixture.ownerId,
          fixture.projectId,
          "official",
        ),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        assembleTccDocument(
          fixture.ownerId,
          fixture.projectId,
          "draft",
        ),
      ).resolves.toMatchObject({ workflow: { state: "APROVADO" } });
    },
  );

  it("converte DOCX com LibreOffice e extrai o texto quando as ferramentas existem", async ({
    skip,
  }) => {
    if (!postgresAvailable) {
      skip();
      return;
    }
    if (!soffice || !pdftotext) {
      console.info(
        "[tcc7.integration] soffice ou pdftotext indisponível; conversão externa ignorada.",
      );
      skip();
      return;
    }
    const sofficeBinary = soffice;
    const pdftotextBinary = pdftotext;

    const fixture = await createFixture();
    await approveProject(fixture);
    const document = await assembleTccDocument(
      fixture.ownerId,
      fixture.projectId,
      "official",
    );
    const docx = exportTccDocument(document, "docx");
    const temporaryDirectory = await mkdtemp(
      join(tmpdir(), "prumo-tcc7-docx-"),
    );

    try {
      const outputDirectory = join(temporaryDirectory, "output");
      const inputPath = join(temporaryDirectory, `${fixture.prefix}.docx`);
      const pdfPath = join(outputDirectory, `${fixture.prefix}.pdf`);
      await mkdir(outputDirectory);
      await writeFile(inputPath, docx.body);

      await execFileAsync(
        sofficeBinary,
        [
          "--headless",
          `-env:UserInstallation=${pathToFileURL(join(temporaryDirectory, "profile")).href}`,
          "--convert-to",
          "pdf",
          "--outdir",
          outputDirectory,
          inputPath,
        ],
        { timeout: 60_000, maxBuffer: 1024 * 1024 },
      );

      const pdf = await readFile(pdfPath);
      expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(pdf.byteLength).toBeGreaterThan(500);
      const { stdout } = await execFileAsync(
        pdftotextBinary,
        ["-layout", pdfPath, "-"],
        { timeout: 30_000, maxBuffer: 1024 * 1024 },
      );
      expect(stdout).toContain(fixture.prefix);
      expect(stdout).toContain("Conteudo real PostgreSQL Prumo");
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  });
});
