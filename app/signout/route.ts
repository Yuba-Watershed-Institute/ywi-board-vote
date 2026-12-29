import { NextResponse, type NextRequest } from "next/server";
import { currentMember, signOut } from "@/lib/auth";
import { voterStatus } from "@/lib/motions";

/**
 * Ends on /signed-out, never on the sign-in form: a director who had voted and signed out took the
 * form for the start of another round of voting.
 */
export async function GET(req: NextRequest) {
  const to = new URL("/signed-out", req.nextUrl.origin);
  try {
    const member = await currentMember();
    if (member) {
      const { waiting, voted } = await voterStatus(member);
      if (waiting > 0) to.searchParams.set("waiting", String(waiting));
      else if (voted) to.searchParams.set("voted", "1");
    }
  } catch { /* the status only picks the wording; signing out must work regardless */ }
  await signOut();
  return NextResponse.redirect(to);
}
