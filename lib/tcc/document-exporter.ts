import { deflateRawSync } from "node:zlib";
import { isValidDocx } from "./docx-validation";
import type {
  AssembledTccSection,
  TccConsolidatedDocument,
  TccDocumentFile,
} from "./document-assembler";
import type { EditorBlock, EditorNode } from "./editor-document.schema";

export type TccExportFormat = "json" | "md" | "docx";

export interface TccExportPayload {
  body: Buffer;
  contentType: string;
  extension: TccExportFormat;
}

const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const DOCX_CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  "</Types>";
const DOCX_RELATIONSHIPS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  "</Relationships>";

export function escapeXml(value: string): string {
  let validXmlText = "";
  for (let index = 0; index < value.length; index += 1) {
    const codePoint = value.codePointAt(index);
    if (codePoint === undefined) continue;
    if (codePoint > 0xffff) index += 1;
    if (
      codePoint === 0x9 ||
      codePoint === 0xa ||
      codePoint === 0xd ||
      (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
      (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
      (codePoint >= 0x10000 && codePoint <= 0x10ffff)
    ) {
      validXmlText += value.slice(
        index - (codePoint > 0xffff ? 1 : 0),
        index + 1,
      );
    }
  }
  return validXmlText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function plainNodeText(node: EditorNode): string {
  switch (node.type) {
    case "text":
      return node.text;
    case "hardBreak":
      return "\n";
    case "paragraph":
    case "heading":
    case "blockquote":
    case "listItem":
    case "tableCell":
      return node.content.map(plainNodeText).join("");
    case "bulletList":
    case "orderedList":
      return node.items.map(plainNodeText).join("\n");
    case "table":
      return node.rows.map(plainNodeText).join("\n");
    case "tableRow":
      return node.cells.map(plainNodeText).join(" | ");
    case "image":
      return node.altText;
    case "attachment":
      return node.displayName;
    case "fileRef":
      return node.label ?? "";
    default: {
      const exhaustive: never = node;
      throw new TypeError(`Nó editorial não suportado: ${String(exhaustive)}`);
    }
  }
}

function markdownInline(nodes: EditorNode[]): string {
  return nodes.map(plainNodeText).join("");
}

function fileLabel(
  fileId: string,
  filesById: ReadonlyMap<string, TccDocumentFile>,
): string {
  return filesById.get(fileId)?.nomeOriginal ?? "referência inválida";
}

function referencedFileId(
  node: { fileId?: string; attachmentId?: string },
): string {
  const fileId = node.fileId ?? node.attachmentId;
  if (!fileId) throw new TypeError("Referência de arquivo sem identificador.");
  return fileId;
}

function blockToMarkdown(
  block: EditorBlock,
  filesById: ReadonlyMap<string, TccDocumentFile>,
): string[] {
  switch (block.type) {
    case "paragraph":
      return [markdownInline(block.content)];
    case "heading":
      return [`${"#".repeat(block.level)} ${markdownInline(block.content)}`];
    case "blockquote":
      return [markdownInline(block.content).split("\n").map((line) => `> ${line}`).join("\n")];
    case "bulletList":
      return block.items.flatMap((item) =>
        item.content.map((child) =>
          blockToMarkdown(child, filesById).map((line) => `- ${line}`),
        ).flat(),
      );
    case "orderedList":
      return block.items.flatMap((item, index) =>
        item.content.map((child) =>
          blockToMarkdown(child, filesById).map((line) => `${block.startAt + index}. ${line}`),
        ).flat(),
      );
    case "table":
      return block.rows.map((row) =>
        `| ${row.cells
          .map((cell) => markdownInline(cell.content).replace(/\|/g, "\\|"))
          .join(" | ")} |`,
      );
    case "image":
      return [
        `[Imagem: ${block.altText} - ${fileLabel(referencedFileId(block), filesById)}]`,
      ];
    case "attachment":
      return [
        `[Anexo: ${block.displayName} - ${fileLabel(referencedFileId(block), filesById)}]`,
      ];
    case "fileRef":
      return [
        `[Arquivo: ${block.label ?? fileLabel(referencedFileId(block), filesById)}]`,
      ];
    default: {
      const exhaustive: never = block;
      throw new TypeError(`Bloco editorial não suportado: ${String(exhaustive)}`);
    }
  }
}

function sectionMarkdown(
  section: AssembledTccSection,
  depth: number,
  filesById: ReadonlyMap<string, TccDocumentFile>,
): string[] {
  const headingLevel = Math.min(6, depth + 1);
  const prefix = section.numberLabel ? `${section.numberLabel}. ` : "";
  const lines = [
    `${"#".repeat(headingLevel)} ${prefix}${section.title}`,
    "",
  ];
  for (const block of section.blocks) {
    lines.push(...blockToMarkdown(block, filesById), "");
  }
  for (const child of section.children) {
    lines.push(...sectionMarkdown(child, depth + 1, filesById));
  }
  return lines;
}

function markdownExport(document: TccConsolidatedDocument): string {
  const filesById = new Map(document.files.map((file) => [file.id, file]));
  const lines = [`# ${document.project.title}`, ""];
  if (document.project.subtitle) lines.push(document.project.subtitle, "");
  if (document.project.abstract) {
    lines.push("## Resumo", "", document.project.abstract, "");
  }
  const authors = document.authors.map((author) => author.name);
  if (authors.length > 0) lines.push(`**Autores:** ${authors.join(", ")}`, "");
  const metadata = [
    document.project.institution,
    document.project.course,
    document.project.program,
    document.project.campus,
    document.project.city,
    document.project.completionYear?.toString(),
  ].filter((value): value is string => Boolean(value));
  if (metadata.length > 0) lines.push(metadata.join(" | "), "");
  if (document.project.keywords.length > 0) {
    lines.push(`**Palavras-chave:** ${document.project.keywords.join("; ")}`, "");
  }

  for (const element of document.automaticElements) {
    if (element.title) lines.push(`## ${element.title}`, "");
    for (const block of element.children) {
      if (block.kind === "spacer") continue;
      const value =
        block.kind === "list"
          ? block.values.join(block.separator)
          : String(block.value);
      lines.push(value, "");
    }
  }
  for (const section of document.sections) {
    lines.push(...sectionMarkdown(section, 1, filesById));
  }
  lines.push(
    "---",
    "",
    `Estado: ${document.workflow.state}`,
    `Digest SHA-256: ${document.digest}`,
    "",
  );
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

function nodeParagraphs(
  node: EditorBlock,
  filesById: ReadonlyMap<string, TccDocumentFile>,
): string[] {
  switch (node.type) {
    case "paragraph":
    case "heading":
    case "blockquote":
      return [plainNodeText(node)];
    case "bulletList":
      return node.items.flatMap((item) =>
        item.content.map((child) => `- ${plainNodeText(child)}`),
      );
    case "orderedList":
      return node.items.flatMap((item, index) =>
        item.content.map((child) => `${node.startAt + index}. ${plainNodeText(child)}`),
      );
    case "table":
      return node.rows.map((row) =>
        row.cells.map((cell) => plainNodeText(cell)).join(" | "),
      );
    case "image":
      return [
        `[Imagem: ${node.altText} - ${fileLabel(referencedFileId(node), filesById)}]`,
      ];
    case "attachment":
      return [
        `[Anexo: ${node.displayName} - ${fileLabel(referencedFileId(node), filesById)}]`,
      ];
    case "fileRef":
      return [`[Arquivo: ${node.label ?? fileLabel(referencedFileId(node), filesById)}]`];
    default: {
      const exhaustive: never = node;
      throw new TypeError(`Bloco editorial não suportado: ${String(exhaustive)}`);
    }
  }
}

function xmlParagraph(
  text: string,
  style?: string,
  alignment?: string,
): string {
  const properties = [
    style ? `<w:pStyle w:val="${escapeXml(style)}"/>` : "",
    alignment ? `<w:jc w:val="${escapeXml(alignment)}"/>` : "",
  ].filter(Boolean);
  const paragraphProperties =
    properties.length > 0 ? `<w:pPr>${properties.join("")}</w:pPr>` : "";
  const runs = normalizeLines(text)
    .map((line, index) =>
      `${index === 0 ? "" : "<w:r><w:br/></w:r>"}<w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`,
    )
    .join("");
  return `<w:p>${paragraphProperties}${runs}</w:p>`;
}

function normalizeLines(value: string): string[] {
  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  return lines.length > 0 ? lines : [""];
}

function renderDocxSection(
  section: AssembledTccSection,
  depth: number,
  filesById: ReadonlyMap<string, TccDocumentFile>,
): string {
  const headingStyle = `Heading${Math.min(depth + 1, 6)}`;
  const heading = xmlParagraph(
    `${section.numberLabel ? `${section.numberLabel}. ` : ""}${section.title}`,
    headingStyle,
  );
  const content = section.blocks
    .flatMap((block) => nodeParagraphs(block, filesById))
    .map((text) => xmlParagraph(text))
    .join("");
  const children = section.children
    .map((child) => renderDocxSection(child, depth + 1, filesById))
    .join("");
  return `${heading}${content}${children}`;
}

function millimetersToTwips(value: number): number {
  return Math.round((value * 1440) / 25.4);
}

function documentXml(document: TccConsolidatedDocument): string {
  const filesById = new Map(document.files.map((file) => [file.id, file]));
  const formatting = document.model.formatting;
  const body: string[] = [
    xmlParagraph(document.project.title, "Title"),
    ...(document.project.subtitle
      ? [xmlParagraph(document.project.subtitle, "Subtitle")]
      : []),
    ...(document.project.abstract
      ? [
          xmlParagraph("Resumo", "Heading1"),
          xmlParagraph(document.project.abstract),
        ]
      : []),
  ];
  const authorNames = document.authors.map((author) => author.name);
  if (authorNames.length > 0) {
    body.push(xmlParagraph(`Autores: ${authorNames.join(", ")}`));
  }
  for (const element of document.automaticElements) {
    if (element.title) body.push(xmlParagraph(element.title, "Heading1"));
    for (const block of element.children) {
      if (block.kind === "spacer") continue;
      const value =
        block.kind === "list"
          ? block.values.join(block.separator)
          : String(block.value);
      body.push(xmlParagraph(value));
    }
  }
  for (const section of document.sections) {
    body.push(renderDocxSection(section, 1, filesById));
  }

  const page = formatting.page;
  const dimensions =
    page.widthMm !== undefined && page.heightMm !== undefined
      ? [page.widthMm, page.heightMm]
      : undefined;
  const [widthMm, heightMm] =
    dimensions && page.orientation === "landscape"
      ? [Math.max(...dimensions), Math.min(...dimensions)]
      : dimensions ?? [];
  const pageSize =
    widthMm !== undefined && heightMm !== undefined
      ? ` w:w="${millimetersToTwips(widthMm)}" w:h="${millimetersToTwips(heightMm)}"`
      : "";
  const orientation =
    page.orientation === "landscape" ? ' w:orient="landscape"' : "";
  const pageMargins = formatting.marginsMm;
  const sectionProperties =
    `<w:sectPr><w:pgSz${pageSize}${orientation}/>` +
    `<w:pgMar w:top="${millimetersToTwips(pageMargins.top)}" w:right="${millimetersToTwips(pageMargins.right)}" w:bottom="${millimetersToTwips(pageMargins.bottom)}" w:left="${millimetersToTwips(pageMargins.left)}"/>` +
    "</w:sectPr>";
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body.join("")}${sectionProperties}</w:body></w:document>`
  );
}

function crc32(bytes: Buffer): number {
  let value = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

function createZip(entries: Array<[string, string]>): Buffer {
  const localRecords: Buffer[] = [];
  const centralRecords: Buffer[] = [];
  let localOffset = 0;

  for (const [name, content] of entries) {
    const nameBytes = Buffer.from(name, "utf8");
    const contentBytes = Buffer.from(content, "utf8");
    const compressedBytes = deflateRawSync(contentBytes);
    const checksum = crc32(contentBytes);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressedBytes.length, 18);
    localHeader.writeUInt32LE(contentBytes.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localRecords.push(localHeader, nameBytes, compressedBytes);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressedBytes.length, 20);
    centralHeader.writeUInt32LE(contentBytes.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt32LE(localOffset, 42);
    centralRecords.push(centralHeader, nameBytes);
    localOffset +=
      localHeader.length + nameBytes.length + compressedBytes.length;
  }

  const centralDirectory = Buffer.concat(centralRecords);
  if (
    localOffset > 0xffffffff ||
    centralDirectory.length > 0xffffffff ||
    entries.length > 0xffff
  ) {
    throw new RangeError("O pacote DOCX excede os limites do formato ZIP.");
  }
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localRecords, centralDirectory, endRecord]);
}

function docxExport(document: TccConsolidatedDocument): Buffer {
  const result = createZip([
    ["[Content_Types].xml", DOCX_CONTENT_TYPES],
    ["_rels/.rels", DOCX_RELATIONSHIPS],
    ["word/document.xml", documentXml(document)],
  ]);
  if (!isValidDocx(result)) {
    throw new Error("O DOCX gerado não passou pela validação OOXML.");
  }
  return result;
}

export function exportTccDocument(
  document: TccConsolidatedDocument,
  format: TccExportFormat,
): TccExportPayload {
  switch (format) {
    case "json":
      return {
        body: Buffer.from(JSON.stringify(document, null, 2), "utf8"),
        contentType: "application/json; charset=utf-8",
        extension: format,
      };
    case "md":
      return {
        body: Buffer.from(markdownExport(document), "utf8"),
        contentType: "text/markdown; charset=utf-8",
        extension: format,
      };
    case "docx":
      return {
        body: docxExport(document),
        contentType: DOCX_MIME_TYPE,
        extension: format,
      };
    default: {
      const exhaustive: never = format;
      throw new TypeError(`Formato de exportação não suportado: ${exhaustive}`);
    }
  }
}
