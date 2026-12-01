import { describe, expect, it } from "vitest";
import { isValidDocx } from "./docx-validation";

const CONTENT_TYPES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
  "</Types>",
].join("");
const DOCUMENT_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>',
].join("");
const RELATIONSHIPS_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
].join("");
const COMMENTED_OVERRIDE_XML = [
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
  '<!-- <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/> -->',
  "</Types>",
].join("");
const COMMENTED_RELATIONSHIP_XML = [
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  '<!-- <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/> -->',
  "</Relationships>",
].join("");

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

function createStoredZip(entries: Array<[string, string]>): Buffer {
  const localRecords: Buffer[] = [];
  const centralRecords: Buffer[] = [];
  let localOffset = 0;

  for (const [name, content] of entries) {
    const nameBytes = Buffer.from(name);
    const contentBytes = Buffer.from(content);
    const checksum = crc32(contentBytes);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(contentBytes.length, 18);
    localHeader.writeUInt32LE(contentBytes.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localRecords.push(localHeader, nameBytes, contentBytes);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(contentBytes.length, 20);
    centralHeader.writeUInt32LE(contentBytes.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt32LE(localOffset, 42);
    centralRecords.push(centralHeader, nameBytes);
    localOffset += localHeader.length + nameBytes.length + contentBytes.length;
  }

  const centralDirectory = Buffer.concat(centralRecords);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localRecords, centralDirectory, endRecord]);
}

function createDocx(parts: {
  contentTypes?: string;
  document?: string | null;
  relationships?: string;
} = {}): Buffer {
  const entries: Array<[string, string]> = [
    ["[Content_Types].xml", parts.contentTypes ?? CONTENT_TYPES_XML],
    ["_rels/.rels", parts.relationships ?? RELATIONSHIPS_XML],
  ];
  if (parts.document !== null) {
    entries.push(["word/document.xml", parts.document ?? DOCUMENT_XML]);
  }
  return createStoredZip(entries);
}

describe("validação de arquivos DOCX", () => {
  it("aceita ZIP com as partes obrigatórias e XML consistente de DOCX", () => {
    expect(isValidDocx(createDocx())).toBe(true);
  });

  it("rejeita Override presente somente em comentário XML", () => {
    expect(
      isValidDocx(createDocx({ contentTypes: COMMENTED_OVERRIDE_XML })),
    ).toBe(false);
  });

  it("rejeita Relationship presente somente em comentário XML", () => {
    expect(
      isValidDocx(createDocx({ relationships: COMMENTED_RELATIONSHIP_XML })),
    ).toBe(false);
  });

  it("rejeita XML malformado", () => {
    expect(
      isValidDocx(
        createDocx({
          contentTypes: CONTENT_TYPES_XML.replace(
            "</Types>",
            "</WrongRoot>",
          ),
        }),
      ),
    ).toBe(false);
  });

  it("rejeita DTDs e XML com quantidade excessiva de elementos", () => {
    const externalEntity = CONTENT_TYPES_XML.replace(
      "<Types ",
      '<!DOCTYPE Types [<!ENTITY x SYSTEM "file:///etc/passwd">]><Types ',
    );
    const tooManyElements = [
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      "<Extension/>".repeat(100_001),
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
      "</Types>",
    ].join("");

    expect(isValidDocx(createDocx({ contentTypes: externalEntity }))).toBe(false);
    expect(isValidDocx(createDocx({ contentTypes: tooManyElements }))).toBe(
      false,
    );
  });

  it("rejeita namespaces incorretos nos componentes OOXML", () => {
    expect(
      isValidDocx(
        createDocx({
          contentTypes: CONTENT_TYPES_XML.replace(
            "http://schemas.openxmlformats.org/package/2006/content-types",
            "urn:wrong-content-types",
          ),
        }),
      ),
    ).toBe(false);
    expect(
      isValidDocx(
        createDocx({
          relationships: RELATIONSHIPS_XML.replace(
            "http://schemas.openxmlformats.org/package/2006/relationships",
            "urn:wrong-relationships",
          ),
        }),
      ),
    ).toBe(false);
    expect(
      isValidDocx(
        createDocx({
          document: DOCUMENT_XML.replace(
            "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
            "urn:wrong-wordprocessing",
          ),
        }),
      ),
    ).toBe(false);
  });

  it("rejeita partes principais ausentes e targets de documento inexistentes", () => {
    expect(isValidDocx(createDocx({ document: null }))).toBe(false);
    expect(
      isValidDocx(
        createDocx({
          relationships: RELATIONSHIPS_XML.replace(
            "Target=\"word/document.xml\"",
            "Target=\"word/missing.xml\"",
          ),
        }),
      ),
    ).toBe(false);
  });

  it("rejeita ZIP malformado e ZIP genérico renomeado para DOCX", () => {
    const genericUpload = {
      name: "arquivo.docx",
      content: createStoredZip([["readme.txt", "conteúdo"]]),
    };

    expect(genericUpload.name.endsWith(".docx")).toBe(true);
    expect(isValidDocx(genericUpload.content)).toBe(false);
    expect(isValidDocx(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(false);
    const malformedZip = createDocx();
    malformedZip.writeUInt32LE(0, malformedZip.length - 22);
    expect(isValidDocx(malformedZip)).toBe(false);
  });
});
