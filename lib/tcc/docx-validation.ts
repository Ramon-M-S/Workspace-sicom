import { inflateRawSync } from "node:zlib";

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_FILE_HEADER = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const MAX_ZIP_ENTRIES = 10_000;
const MAX_DOCX_XML_BYTES = 2 * 1024 * 1024;
const MAX_XML_ELEMENTS = 100_000;
const MAX_XML_DEPTH = 128;
const MAX_XML_ATTRIBUTES_PER_ELEMENT = 256;
const DOCX_MAIN_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const PACKAGE_RELATIONSHIP_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
const CONTENT_TYPES_NAMESPACE =
  "http://schemas.openxmlformats.org/package/2006/content-types";
const PACKAGE_RELATIONSHIPS_NAMESPACE =
  "http://schemas.openxmlformats.org/package/2006/relationships";
const WORDPROCESSING_NAMESPACE =
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";
const XMLNS_NAMESPACE = "http://www.w3.org/2000/xmlns/";

type ZipEntry = {
  name: string;
  flags: number;
  method: number;
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
};

function isWithinBounds(offset: number, length: number, limit: number): boolean {
  return (
    Number.isSafeInteger(offset) &&
    Number.isSafeInteger(length) &&
    offset >= 0 &&
    length >= 0 &&
    offset + length <= limit
  );
}

function containsOnlyXmlCharacters(value: string): boolean {
  let index = 0;
  while (index < value.length) {
    const codePoint = value.codePointAt(index);
    if (codePoint === undefined || !isXmlCharacter(codePoint)) return false;
    index += String.fromCodePoint(codePoint).length;
  }
  return true;
}

function findEndOfCentralDirectory(buffer: Buffer): number {
  const earliest = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= earliest; offset -= 1) {
    if (
      buffer.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY &&
      offset + 22 + buffer.readUInt16LE(offset + 20) === buffer.length
    ) {
      return offset;
    }
  }
  return -1;
}

function parseCentralDirectory(buffer: Buffer): Map<string, ZipEntry> | null {
  const endOffset = findEndOfCentralDirectory(buffer);
  if (endOffset < 0) return null;

  const diskNumber = buffer.readUInt16LE(endOffset + 4);
  const centralDirectoryDisk = buffer.readUInt16LE(endOffset + 6);
  const entriesOnDisk = buffer.readUInt16LE(endOffset + 8);
  const entryCount = buffer.readUInt16LE(endOffset + 10);
  const centralDirectorySize = buffer.readUInt32LE(endOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endOffset + 16);
  if (
    diskNumber !== 0 ||
    centralDirectoryDisk !== 0 ||
    entriesOnDisk !== entryCount ||
    entryCount < 2 ||
    entryCount > MAX_ZIP_ENTRIES ||
    entryCount === 0xffff ||
    centralDirectorySize === 0xffffffff ||
    centralDirectoryOffset === 0xffffffff ||
    centralDirectoryOffset + centralDirectorySize !== endOffset
  ) {
    return null;
  }

  const entries = new Map<string, ZipEntry>();
  const names = new Set<string>();
  let cursor = centralDirectoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (
      !isWithinBounds(cursor, 46, endOffset) ||
      buffer.readUInt32LE(cursor) !== CENTRAL_DIRECTORY_FILE_HEADER
    ) {
      return null;
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc32 = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const headerLength = 46 + nameLength + extraLength + commentLength;
    if (
      nameLength === 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff ||
      !isWithinBounds(cursor, headerLength, endOffset)
    ) {
      return null;
    }

    let name: string;
    try {
      name = new TextDecoder("utf-8", { fatal: true }).decode(
        buffer.subarray(cursor + 46, cursor + 46 + nameLength),
      );
    } catch {
      return null;
    }
    if (
      names.has(name) ||
      name.startsWith("/") ||
      name.includes("\\") ||
      name.split("/").includes("..")
    ) {
      return null;
    }
    names.add(name);
    entries.set(name, {
      name,
      flags,
      method,
      crc32,
      compressedSize,
      uncompressedSize,
      localOffset,
    });
    cursor += headerLength;
  }
  return cursor === endOffset ? entries : null;
}

function createCrc32Table(): Uint32Array {
  const table = new Uint32Array(256);
  for (let index = 0; index < table.length; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
}

const CRC32_TABLE = createCrc32Table();

function calculateCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readZipEntry(buffer: Buffer, entry: ZipEntry): Buffer | null {
  if (
    entry.flags & 0x0001 ||
    entry.flags & 0x0040 ||
    (entry.method !== 0 && entry.method !== 8) ||
    entry.uncompressedSize > MAX_DOCX_XML_BYTES ||
    !isWithinBounds(entry.localOffset, 30, buffer.length) ||
    buffer.readUInt32LE(entry.localOffset) !== LOCAL_FILE_HEADER
  ) {
    return null;
  }

  const localFlags = buffer.readUInt16LE(entry.localOffset + 6);
  const localMethod = buffer.readUInt16LE(entry.localOffset + 8);
  const localNameLength = buffer.readUInt16LE(entry.localOffset + 26);
  const localExtraLength = buffer.readUInt16LE(entry.localOffset + 28);
  const localHeaderLength = 30 + localNameLength + localExtraLength;
  if (
    localFlags !== entry.flags ||
    localMethod !== entry.method ||
    !isWithinBounds(entry.localOffset, localHeaderLength, buffer.length)
  ) {
    return null;
  }
  const localName = buffer.subarray(
    entry.localOffset + 30,
    entry.localOffset + 30 + localNameLength,
  );
  if (localName.toString("utf8") !== entry.name) return null;

  const dataOffset = entry.localOffset + localHeaderLength;
  const centralOffset = buffer.readUInt32LE(
    findEndOfCentralDirectory(buffer) + 16,
  );
  if (
    !isWithinBounds(dataOffset, entry.compressedSize, centralOffset) ||
    (!(entry.flags & 0x0008) &&
      (buffer.readUInt32LE(entry.localOffset + 14) !== entry.crc32 ||
        buffer.readUInt32LE(entry.localOffset + 18) !== entry.compressedSize ||
        buffer.readUInt32LE(entry.localOffset + 22) !== entry.uncompressedSize))
  ) {
    return null;
  }

  const compressed = buffer.subarray(
    dataOffset,
    dataOffset + entry.compressedSize,
  );
  let uncompressed: Buffer;
  try {
    uncompressed =
      entry.method === 0
        ? Buffer.from(compressed)
        : inflateRawSync(compressed, { maxOutputLength: MAX_DOCX_XML_BYTES });
  } catch {
    return null;
  }
  if (
    uncompressed.length !== entry.uncompressedSize ||
    calculateCrc32(uncompressed) !== entry.crc32
  ) {
    return null;
  }
  return uncompressed;
}

type QualifiedName = {
  raw: string;
  prefix: string | null;
  localName: string;
  end: number;
};

type RawXmlAttribute = {
  name: QualifiedName;
  value: string;
};

type XmlElement = {
  namespaceUri: string;
  localName: string;
  depth: number;
  attributes: Map<string, string>;
};

type XmlRoot = {
  namespaceUri: string;
  localName: string;
};

type XmlFrame = {
  qualifiedName: string;
  namespaceChanges: Array<{
    prefix: string;
    hadPrevious: boolean;
    previousValue?: string;
  }>;
};

function isXmlCharacter(codePoint: number): boolean {
  return (
    codePoint === 0x9 ||
    codePoint === 0xa ||
    codePoint === 0xd ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

function isXmlNameStart(codePoint: number): boolean {
  return (
    (codePoint >= 0x41 && codePoint <= 0x5a) ||
    codePoint === 0x5f ||
    (codePoint >= 0x61 && codePoint <= 0x7a) ||
    (codePoint >= 0xc0 && codePoint <= 0xd6) ||
    (codePoint >= 0xd8 && codePoint <= 0xf6) ||
    (codePoint >= 0xf8 && codePoint <= 0x2ff) ||
    (codePoint >= 0x370 && codePoint <= 0x37d) ||
    (codePoint >= 0x37f && codePoint <= 0x1fff) ||
    (codePoint >= 0x200c && codePoint <= 0x200d) ||
    (codePoint >= 0x2070 && codePoint <= 0x218f) ||
    (codePoint >= 0x2c00 && codePoint <= 0x2fef) ||
    (codePoint >= 0x3001 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xf900 && codePoint <= 0xfdcf) ||
    (codePoint >= 0xfdf0 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0xeffff)
  );
}

function isXmlNameCharacter(codePoint: number): boolean {
  return (
    isXmlNameStart(codePoint) ||
    codePoint === 0x3a ||
    codePoint === 0x2d ||
    codePoint === 0x2e ||
    (codePoint >= 0x30 && codePoint <= 0x39) ||
    codePoint === 0xb7 ||
    (codePoint >= 0x300 && codePoint <= 0x36f) ||
    (codePoint >= 0x203f && codePoint <= 0x2040)
  );
}

function readQualifiedName(xml: string, start: number): QualifiedName | null {
  let end = start;
  const firstCodePoint = xml.codePointAt(end);
  if (firstCodePoint === undefined) return null;
  if (!isXmlNameStart(firstCodePoint)) return null;
  end += firstCodePoint > 0xffff ? 2 : 1;

  while (end < xml.length) {
    const codePoint = xml.codePointAt(end);
    if (codePoint === undefined) return null;
    if (!isXmlNameCharacter(codePoint)) break;
    end += codePoint > 0xffff ? 2 : 1;
  }

  const raw = xml.slice(start, end);
  const separator = raw.indexOf(":");
  if (
    separator === 0 ||
    separator === raw.length - 1 ||
    (separator >= 0 && raw.indexOf(":", separator + 1) >= 0)
  ) {
    return null;
  }
  return separator < 0
    ? { raw, prefix: null, localName: raw, end }
    : {
        raw,
        prefix: raw.slice(0, separator),
        localName: raw.slice(separator + 1),
        end,
      };
}

function decodeXmlEntities(value: string): string | null {
  let decoded = "";
  let index = 0;
  while (index < value.length) {
    const codePoint = value.codePointAt(index);
    if (codePoint === undefined || !isXmlCharacter(codePoint)) return null;
    const character = String.fromCodePoint(codePoint);
    if (character !== "&") {
      decoded += character;
      index += character.length;
      continue;
    }

    const semicolon = value.indexOf(";", index + 1);
    if (semicolon < 0) return null;
    const entity = value.slice(index + 1, semicolon);
    if (entity === "amp") decoded += "&";
    else if (entity === "lt") decoded += "<";
    else if (entity === "gt") decoded += ">";
    else if (entity === "apos") decoded += "'";
    else if (entity === "quot") decoded += '"';
    else {
      let referencedCodePoint: number;
      if (/^#x[0-9a-f]+$/i.test(entity)) {
        referencedCodePoint = Number.parseInt(entity.slice(2), 16);
      } else if (/^#[0-9]+$/.test(entity)) {
        referencedCodePoint = Number.parseInt(entity.slice(1), 10);
      } else {
        return null;
      }
      if (!Number.isSafeInteger(referencedCodePoint) || !isXmlCharacter(referencedCodePoint)) {
        return null;
      }
      decoded += String.fromCodePoint(referencedCodePoint);
    }
    index = semicolon + 1;
  }
  return decoded;
}

function isXmlWhitespace(character: string): boolean {
  return character === " " || character === "\t" || character === "\n" || character === "\r";
}

function containsOnlyXmlWhitespace(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (!isXmlWhitespace(value[index])) return false;
  }
  return true;
}

function skipXmlWhitespace(xml: string, start: number): number {
  let index = start;
  while (index < xml.length && isXmlWhitespace(xml[index])) index += 1;
  return index;
}

function isValidXmlDeclaration(data: string): boolean {
  return /^[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(["'])1\.0\1(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(["'])(?:UTF-8|utf-8)\2)?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(["'])(?:yes|no)\3)?[ \t\r\n]*$/.test(
    data,
  );
}

function resolveElementNamespace(
  name: QualifiedName,
  namespaces: Map<string, string>,
): string | null {
  if (name.prefix === null) return namespaces.get("") ?? "";
  if (name.prefix === "xmlns") return null;
  const namespaceUri = namespaces.get(name.prefix);
  return namespaceUri ? namespaceUri : null;
}

function restoreNamespaceBindings(
  changes: XmlFrame["namespaceChanges"],
  namespaces: Map<string, string>,
): void {
  for (let index = changes.length - 1; index >= 0; index -= 1) {
    const change = changes[index];
    if (change.hadPrevious) {
      namespaces.set(change.prefix, change.previousValue ?? "");
    } else {
      namespaces.delete(change.prefix);
    }
  }
}

function parseXmlDocument(
  input: Buffer,
  onElement: (element: XmlElement) => void,
): XmlRoot | null {
  if (input.byteLength > MAX_DOCX_XML_BYTES) return null;
  let xml: string;
  try {
    xml = new TextDecoder("utf-8", { fatal: true }).decode(input);
  } catch {
    return null;
  }
  if (!containsOnlyXmlCharacters(xml)) return null;
  const stack: XmlFrame[] = [];
  const namespaces = new Map<string, string>([
    ["", ""],
    ["xml", XML_NAMESPACE],
  ]);
  let root: XmlRoot | null = null;
  let elementCount = 0;
  let cursor = 0;
  while (cursor < xml.length) {
    const tagStart = xml.indexOf("<", cursor);
    const textEnd = tagStart < 0 ? xml.length : tagStart;
    const text = xml.slice(cursor, textEnd);
    if (
      stack.length === 0 &&
      !containsOnlyXmlWhitespace(text)
    ) {
      return null;
    }
    if (text.includes("]]>") || decodeXmlEntities(text) === null) {
      return null;
    }
    if (tagStart < 0) break;

    if (xml.startsWith("<!--", tagStart)) {
      const end = xml.indexOf("-->", tagStart + 4);
      if (end < 0) return null;
      const comment = xml.slice(tagStart + 4, end);
      if (comment.includes("--") || comment.endsWith("-")) return null;
      cursor = end + 3;
      continue;
    }
    if (xml.startsWith("<?", tagStart)) {
      const end = xml.indexOf("?>", tagStart + 2);
      if (end < 0) return null;
      const processingInstruction = xml.slice(tagStart + 2, end);
      const target = readQualifiedName(processingInstruction, 0);
      if (!target) return null;
      const data = processingInstruction.slice(target.end);
      if (target.raw.toLowerCase() === "xml") {
        if (
          target.raw !== "xml" ||
          tagStart !== 0 ||
          !isValidXmlDeclaration(data)
        ) {
          return null;
        }
      }
      cursor = end + 2;
      continue;
    }
    if (xml.startsWith("<![CDATA[", tagStart) && stack.length > 0) {
      const end = xml.indexOf("]]>", tagStart + 9);
      if (end < 0) return null;
      cursor = end + 3;
      continue;
    }
    if (xml.startsWith("<!", tagStart)) return null;

    if (xml.startsWith("</", tagStart)) {
      const closingName = readQualifiedName(xml, tagStart + 2);
      if (!closingName) return null;
      const closingEnd = skipXmlWhitespace(xml, closingName.end);
      if (xml[closingEnd] !== ">") return null;
      const frame = stack.pop();
      if (!frame || frame.qualifiedName !== closingName.raw) return null;
      restoreNamespaceBindings(frame.namespaceChanges, namespaces);
      cursor = closingEnd + 1;
      continue;
    }

    if (root && stack.length === 0) return null;
    const openingName = readQualifiedName(xml, tagStart + 1);
    if (!openingName) return null;
    let attributeCursor = openingName.end;
    const rawAttributes: RawXmlAttribute[] = [];
    const lexicalAttributeNames = new Set<string>();
    let selfClosing = false;
    while (true) {
      const beforeWhitespace = attributeCursor;
      attributeCursor = skipXmlWhitespace(xml, attributeCursor);
      const separated = attributeCursor > beforeWhitespace;
      if (xml[attributeCursor] === ">") {
        attributeCursor += 1;
        break;
      }
      if (xml[attributeCursor] === "/" && xml[attributeCursor + 1] === ">") {
        selfClosing = true;
        attributeCursor += 2;
        break;
      }
      if (!separated || rawAttributes.length >= MAX_XML_ATTRIBUTES_PER_ELEMENT) {
        return null;
      }

      const attributeName = readQualifiedName(xml, attributeCursor);
      if (!attributeName || lexicalAttributeNames.has(attributeName.raw)) {
        return null;
      }
      lexicalAttributeNames.add(attributeName.raw);
      attributeCursor = skipXmlWhitespace(xml, attributeName.end);
      if (xml[attributeCursor] !== "=") return null;
      attributeCursor = skipXmlWhitespace(xml, attributeCursor + 1);
      const quote = xml[attributeCursor];
      if (quote !== '"' && quote !== "'") return null;
      const valueStart = attributeCursor + 1;
      let valueEnd = valueStart;
      while (
        valueEnd < xml.length &&
        xml[valueEnd] !== quote &&
        xml[valueEnd] !== "<"
      ) {
        valueEnd += 1;
      }
      if (valueEnd >= xml.length || xml[valueEnd] !== quote) return null;
      const value = decodeXmlEntities(xml.slice(valueStart, valueEnd));
      if (value === null) return null;
      rawAttributes.push({ name: attributeName, value });
      attributeCursor = valueEnd + 1;
    }

    const namespaceChanges: XmlFrame["namespaceChanges"] = [];
    for (const attribute of rawAttributes) {
      if (attribute.name.raw === "xmlns") {
        if (
          attribute.value === XML_NAMESPACE ||
          attribute.value === XMLNS_NAMESPACE
        ) {
          return null;
        }
        namespaceChanges.push({
          prefix: "",
          hadPrevious: namespaces.has(""),
          previousValue: namespaces.get(""),
        });
        namespaces.set("", attribute.value);
      } else if (attribute.name.prefix === "xmlns") {
        const prefix = attribute.name.localName;
        if (
          prefix === "xmlns" ||
          (prefix === "xml" && attribute.value !== XML_NAMESPACE) ||
          (prefix !== "xml" &&
            (attribute.value === XML_NAMESPACE ||
              attribute.value === XMLNS_NAMESPACE ||
              attribute.value.length === 0))
        ) {
          return null;
        }
        namespaceChanges.push({
          prefix,
          hadPrevious: namespaces.has(prefix),
          previousValue: namespaces.get(prefix),
        });
        namespaces.set(prefix, attribute.value);
      }
    }

    const elementNamespace = resolveElementNamespace(openingName, namespaces);
    if (elementNamespace === null) return null;
    const resolvedAttributes = new Map<string, string>();
    for (const attribute of rawAttributes) {
      if (
        attribute.name.raw === "xmlns" ||
        attribute.name.prefix === "xmlns"
      ) {
        continue;
      }
      const namespaceUri =
        attribute.name.prefix === null
          ? ""
          : namespaces.get(attribute.name.prefix);
      if (namespaceUri === undefined || namespaceUri === XMLNS_NAMESPACE) {
        return null;
      }
      const expandedName = `${namespaceUri}\u0000${attribute.name.localName}`;
      if (resolvedAttributes.has(expandedName)) return null;
      resolvedAttributes.set(expandedName, attribute.value);
    }

    if (stack.length >= MAX_XML_DEPTH) return null;
    elementCount += 1;
    if (elementCount > MAX_XML_ELEMENTS) return null;
    if (stack.length === 0) {
      if (root) return null;
      root = {
        namespaceUri: elementNamespace,
        localName: openingName.localName,
      };
    }
    onElement({
      namespaceUri: elementNamespace,
      localName: openingName.localName,
      depth: stack.length,
      attributes: resolvedAttributes,
    });

    if (!selfClosing) {
      stack.push({
        qualifiedName: openingName.raw,
        namespaceChanges,
      });
    } else {
      restoreNamespaceBindings(namespaceChanges, namespaces);
    }
    cursor = attributeCursor;
  }
  return root && stack.length === 0 ? root : null;
}

function getUnqualifiedAttribute(
  element: XmlElement,
  localName: string,
): string | undefined {
  return element.attributes.get(`\u0000${localName}`);
}

function hasWordMainContentType(input: Buffer): boolean {
  let declarationCount = 0;
  let valid = true;
  const root = parseXmlDocument(input, (element) => {
    if (
      element.depth === 0 &&
      (element.namespaceUri !== CONTENT_TYPES_NAMESPACE ||
        element.localName !== "Types")
    ) {
      valid = false;
    }
    if (
      element.depth === 1 &&
      element.namespaceUri === CONTENT_TYPES_NAMESPACE &&
      element.localName === "Override" &&
      getUnqualifiedAttribute(element, "PartName") === "/word/document.xml"
    ) {
      declarationCount += 1;
      if (
        getUnqualifiedAttribute(element, "ContentType") !==
        DOCX_MAIN_CONTENT_TYPE
      ) {
        valid = false;
      }
    }
  });
  return (
    valid &&
    root?.namespaceUri === CONTENT_TYPES_NAMESPACE &&
    root.localName === "Types" &&
    declarationCount === 1
  );
}

function hasMainDocumentRelationship(input: Buffer): boolean {
  let relationshipCount = 0;
  let valid = true;
  const relationshipIds = new Set<string>();
  const root = parseXmlDocument(input, (element) => {
    if (
      element.depth === 0 &&
      (element.namespaceUri !== PACKAGE_RELATIONSHIPS_NAMESPACE ||
        element.localName !== "Relationships")
    ) {
      valid = false;
    }
    if (
      element.depth !== 1 ||
      element.namespaceUri !== PACKAGE_RELATIONSHIPS_NAMESPACE ||
      element.localName !== "Relationship"
    ) {
      return;
    }

    const id = getUnqualifiedAttribute(element, "Id");
    const type = getUnqualifiedAttribute(element, "Type");
    const target = getUnqualifiedAttribute(element, "Target");
    const targetMode = getUnqualifiedAttribute(element, "TargetMode");
    if (
      !id ||
      !type ||
      !target ||
      relationshipIds.has(id) ||
      (targetMode !== undefined &&
        targetMode !== "Internal" &&
        targetMode !== "External")
    ) {
      valid = false;
      return;
    }
    relationshipIds.add(id);

    if (type === PACKAGE_RELATIONSHIP_TYPE) {
      relationshipCount += 1;
      if (target !== "word/document.xml" || targetMode === "External") {
        valid = false;
      }
    }
  });
  return (
    valid &&
    root?.namespaceUri === PACKAGE_RELATIONSHIPS_NAMESPACE &&
    root.localName === "Relationships" &&
    relationshipCount === 1
  );
}

function hasWordDocumentBody(input: Buffer): boolean {
  let bodyCount = 0;
  let valid = true;
  const root = parseXmlDocument(input, (element) => {
    if (
      element.depth === 0 &&
      (element.namespaceUri !== WORDPROCESSING_NAMESPACE ||
        element.localName !== "document")
    ) {
      valid = false;
    }
    if (
      element.depth === 1 &&
      element.namespaceUri === WORDPROCESSING_NAMESPACE &&
      element.localName === "body"
    ) {
      bodyCount += 1;
    }
  });
  return (
    valid &&
    root?.namespaceUri === WORDPROCESSING_NAMESPACE &&
    root.localName === "document" &&
    bodyCount === 1
  );
}

export function isValidDocx(input: Uint8Array): boolean {
  try {
    const buffer = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
    const entries = parseCentralDirectory(buffer);
    if (!entries) return false;
    const contentTypesEntry = entries.get("[Content_Types].xml");
    const documentEntry = entries.get("word/document.xml");
    const relationshipsEntry = entries.get("_rels/.rels");
    if (!contentTypesEntry || !documentEntry || !relationshipsEntry) return false;
    const contentTypesBytes = readZipEntry(buffer, contentTypesEntry);
    const documentBytes = readZipEntry(buffer, documentEntry);
    const relationshipsBytes = readZipEntry(buffer, relationshipsEntry);
    if (!contentTypesBytes || !documentBytes || !relationshipsBytes) return false;
    return (
      hasWordMainContentType(contentTypesBytes) &&
      hasMainDocumentRelationship(relationshipsBytes) &&
      hasWordDocumentBody(documentBytes)
    );
  } catch {
    return false;
  }
}
