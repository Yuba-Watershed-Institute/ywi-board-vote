import { voteAction } from "../actions";

const LABEL = { aye: "Aye", nay: "Nay", abstain: "Abstain" } as const;
const fmt = (d: Date | string) => new Date(d).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" });

export default function VoteButtons({ motionId, current, castAt, disabled, back }: {
  motionId: number; current: "aye" | "nay" | "abstain" | null; castAt?: Date | string | null; disabled?: boolean; back: string;
}) {
  const opts: Array<["aye" | "nay" | "abstain", string]> = [["aye", "Aye"], ["nay", "Nay"], ["abstain", "Abstain"]];
  return (
    <>
      <p className={`votestatus${current ? " recorded" : ""}`}>
        {current
          ? <><b>Your vote: {LABEL[current]}</b>, recorded{castAt ? ` ${fmt(castAt)}` : ""}. This one vote covers the whole motion. You can change it until the motion closes.</>
          : <><b>You haven&apos;t voted yet.</b> Press Aye, Nay, or Abstain. One vote covers the whole motion.</>}
      </p>
      <form action={voteAction} className="votebar">
        <input type="hidden" name="motion_id" value={motionId} />
        <input type="hidden" name="back" value={back} />
        {opts.map(([v, label]) => (
          <button key={v} type="submit" name="choice" value={v} disabled={disabled}
            className={`${v}${current === v ? " selected" : ""}`}>
            {current === v ? "✓ " : ""}{label}
          </button>
        ))}
      </form>
    </>
  );
}
