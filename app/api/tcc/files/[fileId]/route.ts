import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import { getTccProjectFile } from "@/lib/tcc/file-service";

type RouteContext = { params: { fileId: string } };

export async function GET(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const { metadata, content } = await getTccProjectFile(
      userId,
      parseResourceId(params.fileId),
    );
    if (new URL(request.url).searchParams.get("metadata") === "1") {
      return NextResponse.json(metadata);
    }
    const encodedName = encodeURIComponent(metadata.nomeOriginal).replace(
      /['()*]/g,
      (character) =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": metadata.mimeType,
        "Content-Length": String(content.byteLength),
        "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
