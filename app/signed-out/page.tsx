import Link from "next/link";
import { redirect } from "next/navigation";
import { currentMember } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Where "Sign out" lands. The query only picks the wording; see app/signout/route.ts. */
export default async function SignedOutPage({ searchParams }: { searchParams: Promise<{ waiting?: string; voted?: string }> }) {
  if (await currentMember()) redirect("/motions");
  const { waiting, voted } = await searchParams;
  const n = Number(waiting) || 0;
  return (
    <>
      <h1>{n > 0 ? "You're signed out, but not done voting" : voted ? "Thanks for voting. You're done." : "You're signed out"}</h1>
      <div className="card">
        {n > 0 ? (
          <p style={{ margin: 0 }}>{n === 1 ? "One open motion still needs" : `${n} open motions still need`} your vote. Any votes you already cast are saved.</p>
        ) : voted ? (
          <p style={{ margin: 0 }}>Your vote is recorded and you&apos;re signed out. There is nothing more to do; you can close this page.</p>
        ) : (
          <p style={{ margin: 0 }}>You can close this page.</p>
        )}
      </div>
      <p className="muted small">
        {n > 0 ? <><Link href="/">Sign in again</Link> to finish voting.</> : <>Need to get back in? <Link href="/">Sign in again</Link>.</>}
      </p>
    </>
  );
}
