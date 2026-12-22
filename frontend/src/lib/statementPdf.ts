import type { ParseResult, ParsedRow } from "./statement";
import { categorise, parseStatement, toIso } from "./statement";

/**
 * PDF bank statements, read entirely in the browser with pdf.js (nothing is uploaded).
 * 1) rebuild each visual line from text positions, with big gaps turned into tab-separated cells
 * 2) try the header-based parser on that table
 * 3) fall back to a layout-free parser: a row starts with a date; the last number is the running
 *    balance, and the change in balance tells us debit vs credit (works for SBI, HDFC, ICICI, Axis…)
 */

export class PdfPasswordError extends Error { constructor(public wrong: boolean) { super(wrong ? "Incorrect PDF password." : "This PDF is password-protected."); } }

type Item = { str: string; x: number; y: number; w: number };

async function loadLines(data: ArrayBuffer, password?: string): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/build/pdf");
  (pdfjs as any).GlobalWorkerOptions.workerSrc = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/pdf.worker.min.js`;
  let doc: any;
  try {
    doc = await (pdfjs as any).getDocument({ data: new Uint8Array(data), password, isEvalSupported: false }).promise;
  } catch (e: any) {
    if (e?.name === "PasswordException") throw new PdfPasswordError(e.code === 2);
    throw new Error("Couldn't read this PDF. If it's a scanned image, download the CSV statement instead.");
  }
  const out: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items: Item[] = tc.items.filter((i: any) => i.str && i.str.trim()).map((i: any) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width || i.str.length * 4 }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: Item[][] = [];
    for (const it of items) {
      const r = rows.find((row) => Math.abs(row[0].y - it.y) < 3);
      if (r) r.push(it); else rows.push([it]);
    }
    rows.sort((a, b) => b[0].y - a[0].y);
    for (const r of rows) {
      r.sort((a, b) => a.x - b.x);
      let line = "", end = -1e9;
      for (const it of r) { line += end < -1e8 ? it.str : (it.x - end > 6 ? "\t" : it.x - end > 1.5 ? " " : "") + it.str; end = it.x + it.w; }
      out.push(line.trim());
    }
  }
  if (!out.join("").trim()) throw new Error("This PDF has no readable text (it may be a scanned image). Download the CSV statement instead.");
  return out;
}

const DATE_START = /^(\d{1,2}[-/. ](?:\d{1,2}|[A-Za-z]{3,9})[-/., ]+\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Za-z]{3} \d{1,2},? \d{4})/;
const MONEY = /-?\(?₹?\s?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})|-?\(?₹?\s?\d+\.\d{2}\)?/g;
const toNum = (s: string) => { const neg = /^-|^\(/.test(s.trim()); const v = parseFloat(s.replace(/[^0-9.]/g, "")) || 0; return neg ? -v : v; };

function layoutFree(lines: string[]): ParseResult {
  type Raw = { date: string; text: string; nums: number[]; flag: string };
  const raws: Raw[] = [];
  let openingBalance: number | null = null;
  for (const line of lines) {
    const flat = line.replace(/\t/g, " ").replace(/\s+/g, " ").trim();
    const ob = flat.match(/(opening balance|brought forward|b\/f|balance as on)[^]*?([\d,]+\.\d{2})/i);
    if (ob && openingBalance === null) openingBalance = toNum(ob[2]);
    const dm = flat.match(DATE_START);
    if (dm && toIso(dm[1])) {
      let rest = flat.slice(dm[0].length).trim();
      const vd = rest.match(DATE_START); if (vd && toIso(vd[1])) rest = rest.replace(vd[0], " "); // value date column
      const nums = (rest.match(MONEY) || []).map(toNum);
      const flag = (rest.match(/\b(Dr|Cr|DR|CR)\b\.?\s*$/) || [""])[0];
      const text = rest.replace(MONEY, " ").replace(/\b(Dr|Cr|DR|CR)\b\.?/g, " ").replace(/\s+/g, " ").trim();
      raws.push({ date: toIso(dm[1]), text, nums, flag });
    } else if (raws.length && flat && !/page \d|statement|balance|total|^date|narration|particulars|withdrawal|deposit/i.test(flat)) {
      const last = raws[raws.length - 1];
      const extra = (flat.match(MONEY) || []).map(toNum);
      if (!last.nums.length && extra.length) last.nums = extra;
      last.text = (last.text + " " + flat.replace(MONEY, " ")).replace(/\s+/g, " ").trim();
    }
  }
  const rows: ParsedRow[] = [];
  let skipped = 0, prevBal = openingBalance;
  for (const r of raws) {
    if (/opening balance|closing balance|b\/f|c\/f/i.test(r.text)) { if (r.nums.length) prevBal = r.nums[r.nums.length - 1]; continue; }
    if (!r.nums.length) { skipped++; continue; }
    let signed = 0;
    if (r.nums.length >= 2) {
      const bal = r.nums[r.nums.length - 1], amt = Math.abs(r.nums[r.nums.length - 2]);
      if (prevBal !== null && Math.abs(Math.abs(bal - prevBal) - amt) < 0.02) signed = bal - prevBal;
      else if (r.flag) signed = /dr/i.test(r.flag) ? -amt : amt;
      else signed = /\b(cr|credit|deposit|salary|refund|interest|received|by transfer|from)\b|upi\/cr/i.test(r.text) ? amt : -amt;
      prevBal = bal;
    } else {
      const amt = Math.abs(r.nums[0]);
      signed = /dr/i.test(r.flag) ? -amt : r.flag ? amt : /\b(cr|credit|deposit|salary|refund|interest)\b|upi\/cr/i.test(r.text) ? amt : -amt;
    }
    const amount = Math.round(Math.abs(signed) * 100) / 100;
    if (!amount) { skipped++; continue; }
    const auto = categorise(r.text);
    const type: ParsedRow["type"] = auto.type === "investment" && signed < 0 ? "investment" : signed > 0 ? "income" : "expense";
    let category = auto.category;
    if (type === "income" && !["Salary", "Bonus", "Freelance", "Interest", "Refund"].includes(category)) category = /upi|imps|neft/i.test(r.text) ? "UPI Transfer" : "Others";
    const merchant = (r.text.split(/[/\-|]/).map((p) => p.trim()).find((p) => /[a-z]{3,}/i.test(p) && !/^(upi|dr|cr|imps|neft|payment|transfer|to|by|ach ?d|ach|nach)$/i.test(p) && !p.includes("@")) || r.text || "Imported").slice(0, 40);
    rows.push({ date: r.date, amount, type, category, merchant, payment_method: /upi/i.test(r.text) ? "UPI" : /nach|ach|ecs|si-/i.test(r.text) ? "Auto-debit" : /neft|imps|rtgs/i.test(r.text) ? "NEFT/IMPS" : /atm|cash/i.test(r.text) ? "Cash" : /pos|card/i.test(r.text) ? "Debit Card" : "UPI", description: r.text.slice(0, 120) || null });
  }
  return { rows, skipped, errors: rows.length ? [] : ["Couldn't find transactions in this PDF. Try the CSV/Excel statement from net banking."] };
}

export async function parsePdfStatement(data: ArrayBuffer, password?: string): Promise<ParseResult> {
  const lines = await loadLines(data, password);
  const viaHeader = parseStatement(lines.join("\n"));
  const viaLayout = layoutFree(lines);
  // PDFs drop empty cells, so column positions are unreliable: prefer the balance-based parser
  return viaLayout.rows.length ? viaLayout : viaHeader;
}
