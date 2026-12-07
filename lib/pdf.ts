import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { MotionDetail } from "./motions";
import { consentLabel } from "./db";

const TZ = "America/Los_Angeles";
function fmt(d: Date | string | null): string {
  if (!d) return "";
  return new Date(d).toLocaleString("en-US", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }) + " PT";
}
function fmtDate(d: Date | string | null): string {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-US", { timeZone: TZ, dateStyle: "long" });
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, "").split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (const w of words) {
      const trial = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(trial, size) > width && line) { out.push(line); line = w; }
      else line = trial;
    }
    out.push(line);
  }
  return out;
}

/**
 * "2026 Consent 3 - Approve the August minutes 2026 09 28.pdf": the label keeps it unique, the date at
 * the end is the close date (or today, for a record printed while voting is still open).
 */
export function writtenConsentFilename(m: MotionDetail): string {
  const when = new Date(m.closed_at ?? new Date());
  const ymd = when.toLocaleDateString("en-CA", { timeZone: TZ }).replace(/-/g, " ");
  const title = m.title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).trim();
  return `${consentLabel(m) ?? `motion ${m.id}`} - ${title} ${ymd}.pdf`;
}

/**
 * The download URL ends with the file name itself, so a browser that names a saved PDF after the last
 * part of the URL (rather than the Content-Disposition header) still gets the right name.
 */
export function writtenConsentPath(m: MotionDetail): string {
  return `/motions/${m.id}/consent/${encodeURIComponent(writtenConsentFilename(m))}`;
}

export async function writtenConsentPdf(m: MotionDetail): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 60;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const grey = rgb(0.35, 0.35, 0.35);

  const line = (txt: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; gap?: number; x?: number } = {}) => {
    const size = opts.size ?? 10.5;
    const f = opts.font ?? font;
    if (y < M + size) { page = doc.addPage([W, H]); y = H - M; }
    page.drawText(txt, { x: opts.x ?? M, y, size, font: f, color: opts.color ?? rgb(0, 0, 0) });
    y -= size + (opts.gap ?? 4);
  };
  const para = (txt: string, size = 10.5, f = font) => {
    for (const l of wrap(txt, f, size, W - 2 * M)) line(l, { size, font: f });
  };
  const rule = () => { y -= 4; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: grey }); y -= 12; };

  line("Yuba Watershed Institute", { size: 9, color: grey, gap: 2 });
  line("Board of Directors", { size: 9, color: grey, gap: 10 });
  line(m.unanimous ? "Unanimous Written Consent of the Board of Directors" : "Record of Board Vote Taken by Electronic Ballot", { size: 15, font: bold, gap: 6 });
  const label = consentLabel(m);
  if (label) line(label, { size: 12, font: bold, gap: 6 });
  line(`Action without a meeting. Motion #${m.id}. Record generated ${fmt(new Date())}.`, { size: 9, color: grey, gap: 10 });
  rule();

  line("Motion", { size: 11, font: bold, gap: 6 });
  para(m.title, 11, bold);
  if (m.body) { y -= 2; para(m.body); }
  if (m.details_corrected_at) { y -= 2; para(`Details corrected by ${m.details_corrected_by}, ${fmt(m.details_corrected_at)}: ${m.details_correction}. Motion wording unchanged.`, 9); }
  y -= 4;
  if (m.drafter_name && m.drafted_by !== m.moved_by_id) {
    line(`Drafted by ${m.drafter_name}, ${fmt(m.drafted_at)}${m.amended ? "; wording amended by the mover" : ""}`, { size: 10, color: grey });
  }
  line(`Moved by ${m.moved_by || "—"}${m.moved_at ? `, ${fmt(m.moved_at)}` : ""}`, { size: 10, color: grey });
  line(`Seconded by ${m.seconded_by || "—"}${m.seconded_at ? `, ${fmt(m.seconded_at)}` : ""}`, { size: 10, color: grey });
  line(`Ballot opened: ${m.opened_at ? fmt(m.opened_at) : "not yet"}`, { size: 10, color: grey });
  if (m.closes_at) line(`Voting deadline: ${fmt(m.closes_at)}`, { size: 10, color: grey });
  line(`Ballot closed: ${m.closed_at ? fmt(m.closed_at) : "still open"}`, { size: 10, color: grey, gap: 10 });
  rule();

  line("Votes of the directors", { size: 11, font: bold, gap: 8 });
  const cols = { name: M, vote: M + 230, at: M + 320 };
  page.drawText("Director", { x: cols.name, y, size: 9, font: bold, color: grey });
  page.drawText("Vote", { x: cols.vote, y, size: 9, font: bold, color: grey });
  page.drawText("Recorded", { x: cols.at, y, size: 9, font: bold, color: grey });
  y -= 16;
  for (const v of m.voters) {
    if (y < M + 20) { page = doc.addPage([W, H]); y = H - M; }
    const choice = v.choice ? v.choice.toUpperCase() : "No vote recorded";
    page.drawText(v.name, { x: cols.name, y, size: 10.5, font });
    page.drawText(choice, { x: cols.vote, y, size: 10.5, font: v.choice ? bold : font, color: v.choice ? rgb(0, 0, 0) : grey });
    page.drawText(v.cast_at ? fmt(v.cast_at) + (v.source === "email" ? " (by email)" : "") : "", { x: cols.at, y, size: 9.5, font, color: grey });
    y -= 17;
  }
  y -= 4; rule();

  const t = m.tally;
  line(`Tally: ${t.aye} aye, ${t.nay} nay, ${t.abstain} abstain, ${t.pending} not voting, of ${t.total} directors entitled to vote.`, { size: 10.5, font: bold, gap: 8 });
  if (m.unanimous) {
    para("All directors entitled to vote consented in writing to the action above. Under California Corporations Code section 5211(b), an action taken by unanimous written consent has the same force and effect as a unanimous vote at a meeting of the board. This record shall be filed with the minutes of the board.");
  } else {
    para("This vote was not unanimous among all directors entitled to vote, or not every director recorded a vote. Under California Corporations Code section 5211(b), board action taken without a meeting requires the written consent of all directors. This record documents the directors' expressed positions; the action should be placed on the agenda and ratified at the next duly noticed meeting of the board, and this record filed with those minutes.");
  }
  y -= 10;
  line("Secretary's attestation", { size: 11, font: bold, gap: 8 });
  const byEmail = m.voters.some((v) => v.source === "email");
  para(byEmail
    ? "I certify that the above is a true record of the votes cast by the directors of the Yuba Watershed Institute. Votes marked \"by email\" were cast in the board's email correspondence and transcribed into the electronic voting system; the remainder were cast in the system by directors signed in with a one-time link sent to the email address on file."
    : "I certify that the above is a true record of the votes cast by the directors of the Yuba Watershed Institute through the board's electronic voting system, each director having signed in with a one-time link sent to the email address on file.");
  y -= 24;
  page.drawLine({ start: { x: M, y }, end: { x: M + 230, y }, thickness: 0.6 });
  page.drawLine({ start: { x: M + 280, y }, end: { x: M + 420, y }, thickness: 0.6 });
  y -= 12;
  line("Secretary", { size: 9, color: grey, gap: 0 });
  page.drawText("Date", { x: M + 280, y: y + 9, size: 9, font, color: grey });
  y -= 6;
  page.drawText(`Filed with minutes of the meeting held: ____________________  (${fmtDate(new Date())})`, { x: M, y: y - 14, size: 9, font, color: grey });

  return doc.save();
}

/**
 * The optional certificate is offered only for a closed motion that every director entitled to vote
 * approved: it certifies an action taken, and a non-unanimous ballot is not board action until ratified.
 */
export function certificateAvailable(m: MotionDetail): boolean {
  return m.status === "closed" && m.unanimous;
}

/** "2026 Consent 3 - Certificate - Approve the August minutes 2026 09 28.pdf" */
export function certificateFilename(m: MotionDetail): string {
  return writtenConsentFilename(m).replace(/^(.*?) - /, "$1 - Certificate - ");
}

export function certificatePath(m: MotionDetail): string {
  return `/motions/${m.id}/certificate/${encodeURIComponent(certificateFilename(m))}`;
}

/**
 * Certificate of a board action, for a third party (a bank, a funder) that wants the resolution signed by
 * the Secretary and the President rather than meeting minutes. Page 1 is the certificate with both
 * signature blocks; the written-consent record follows as Exhibit A, so the votes travel with it.
 * Officer names are left blank to print and sign: the roster does not record who holds which office.
 */
export async function certificatePdf(m: MotionDetail): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 60;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const grey = rgb(0.35, 0.35, 0.35);
  const black = rgb(0, 0, 0);

  const line = (txt: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; gap?: number; x?: number } = {}) => {
    const size = opts.size ?? 10.5;
    if (y < M + size) { page = doc.addPage([W, H]); y = H - M; }
    page.drawText(txt, { x: opts.x ?? M, y, size, font: opts.font ?? font, color: opts.color ?? black });
    y -= size + (opts.gap ?? 4);
  };
  const para = (txt: string, opts: { size?: number; font?: PDFFont; indent?: number; gap?: number } = {}) => {
    const size = opts.size ?? 10.5, indent = opts.indent ?? 0;
    const ls = wrap(txt, opts.font ?? font, size, W - 2 * M - indent);
    ls.forEach((l, i) => line(l, { size, font: opts.font, x: M + indent, gap: i === ls.length - 1 ? (opts.gap ?? 4) : 4 }));
  };
  const numbered = (n: number, txt: string) => {
    if (y < M + 30) { page = doc.addPage([W, H]); y = H - M; }
    page.drawText(`${n}.`, { x: M, y, size: 10.5, font });
    para(txt, { indent: 18, gap: 10 });
  };

  const label = consentLabel(m);
  const effective = fmtDate(m.closed_at);
  const directors = m.voters.filter((v) => v.choice === "aye").map((v) => v.name.replace(/\s*\(.*\)\s*$/, ""));

  line("Yuba Watershed Institute", { size: 9, color: grey, gap: 2 });
  line("Board of Directors", { size: 9, color: grey, gap: 10 });
  line("Certificate of Action of the Board of Directors", { size: 15, font: bold, gap: 6 });
  line(`Taken by unanimous written consent without a meeting${label ? `: ${label}` : ""}`, { size: 11, font: bold, gap: 14 });

  para("The undersigned, being the Secretary and the President of the Yuba Watershed Institute, a California nonprofit public benefit corporation (the \"Corporation\"), each certify that:", { gap: 10 });
  numbered(1, `On ${effective}, the Board of Directors of the Corporation adopted the following resolution by the unanimous written consent of the directors, without a meeting, as permitted by section 5211(b) of the California Corporations Code and the bylaws of the Corporation:`);

  // The resolution itself, set off from the certificate text.
  y -= 2;
  const top = y + 12;
  para(m.title, { font: bold, indent: 30, gap: 6 });
  if (m.body) para(m.body, { indent: 30, gap: 4 });
  page.drawLine({ start: { x: M + 20, y: top }, end: { x: M + 20, y: y + 8 }, thickness: 1.2, color: grey });
  y -= 10;

  numbered(2, `Each of the ${m.tally.total} directors entitled to vote consented to the resolution in writing: ${directors.join(", ")}. Their consents are filed with the minutes of the proceedings of the Board.`);
  numbered(3, "The resolution has not been amended, modified, or rescinded, and it remains in full force and effect on the date of this certificate.");
  numbered(4, `Attached as Exhibit A is the Corporation's record of the written consent${label ? ` (${label})` : ""}, showing each director's consent and when it was given.`);

  // Two signature blocks, one above the other.
  const sigBlock = (office: string) => {
    if (y < M + 110) { page = doc.addPage([W, H]); y = H - M; }
    y -= 30;
    page.drawLine({ start: { x: M, y }, end: { x: M + 270, y }, thickness: 0.6 });
    page.drawLine({ start: { x: M + 310, y }, end: { x: W - M, y }, thickness: 0.6 });
    y -= 12;
    page.drawText(`Signature, ${office}`, { x: M, y, size: 9, font, color: grey });
    page.drawText("Date", { x: M + 310, y, size: 9, font, color: grey });
    y -= 30;
    page.drawLine({ start: { x: M, y }, end: { x: M + 270, y }, thickness: 0.6 });
    y -= 12;
    page.drawText("Printed name", { x: M, y, size: 9, font, color: grey });
    y -= 8;
  };
  y -= 6;
  sigBlock("Secretary");
  y -= 6;
  sigBlock("President");

  // Exhibit A: the written-consent record, page for page, marked in the top margin.
  const record = await PDFDocument.load(await writtenConsentPdf(m));
  const copied = await doc.copyPages(record, record.getPageIndices());
  copied.forEach((p, i) => {
    doc.addPage(p);
    const tag = copied.length > 1 ? `Exhibit A, page ${i + 1} of ${copied.length}` : "Exhibit A";
    p.drawText(tag, { x: W - M - bold.widthOfTextAtSize(tag, 9), y: H - 36, size: 9, font: bold, color: grey });
  });

  return doc.save();
}
