import { NextResponse, type NextRequest } from "next/server";
import { currentMember } from "@/lib/auth";
import { getMotion } from "@/lib/motions";
import { certificateAvailable, certificateFilename, certificatePdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

/**
 * GET /motions/:id/certificate/:file. The optional certificate for the Secretary and President to sign,
 * with the written-consent record attached. As with the consent PDF, the file segment is decorative.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string; file: string }> }) {
  const member = await currentMember();
  if (!member) return NextResponse.redirect(new URL("/", req.nextUrl.origin));
  const { id } = await ctx.params;
  const m = await getMotion(Number(id));
  if (!m) return new NextResponse("Not found", { status: 404 });
  if (!certificateAvailable(m)) {
    return new NextResponse("A certificate is only available for a closed motion approved by unanimous written consent.", { status: 409 });
  }
  const bytes = await certificatePdf(m);
  const filename = certificateFilename(m);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\x20-\x7e]|"/g, "")}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
