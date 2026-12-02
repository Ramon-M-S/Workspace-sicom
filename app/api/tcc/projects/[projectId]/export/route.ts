import { NextResponse } from "next/server";
import {
  tccExportQuerySchema,
  tccResourceIdSchema,
} from "@/lib/tcc/api-schemas";
import { runTccApi } from "@/lib/tcc/api";
import { assembleTccDocument } from "@/lib/tcc/document-assembler";
import { exportTccDocument } from "@/lib/tcc/document-exporter";

type RouteContext = { params: { projectId: string } };

function queryObject(searchParams: URLSearchParams): Record<string, unknown> {
  return Object.fromEntries(
    Array.from(new Set(searchParams.keys())).map((key) => {
      const values = searchParams.getAll(key);
      return [key, values.length === 1 ? values[0] : values];
    }),
  );
}

function sanitizedFileStem(title: string): string {
  const sanitized = title
    .normalize("NFKC")
    .replace(/[\\/\0-\x1f\x7f]/g, " ")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 100);
  return sanitized || "projeto-tcc";
}

function encodedFileName(fileName: string): string {
  return encodeURIComponent(fileName).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export async function GET(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const projectId = tccResourceIdSchema.parse(params.projectId);
    const query = tccExportQuerySchema.parse(
      queryObject(new URL(request.url).searchParams),
    );
    const document = await assembleTccDocument(userId, projectId, query.mode);
    const exported = exportTccDocument(document, query.format);
    const fileName = `${sanitizedFileStem(document.project.title)}.${exported.extension}`;
    const asciiName = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_");
    return new NextResponse(new Uint8Array(exported.body), {
      headers: {
        "Content-Type": exported.contentType,
        "Content-Length": String(exported.body.byteLength),
        "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedFileName(fileName)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  });
}
