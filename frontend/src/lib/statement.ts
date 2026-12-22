import type { Transaction } from "./types";

/**
 * Bank-statement parser for Indian bank exports (SBI, HDFC, ICICI, Axis, Kotak, PNB, BoB, Union,
 * Canara, IDFC, Paytm/PhonePe exports, plus finVerse's own CSV).
 * - finds the header row even when the file starts with account-holder lines
 * - accepts comma, semicolon, tab or pipe separators and HTML-table ".xls" exports
 * - understands Debit/Credit, Withdrawal/Deposit, Amount + Dr/Cr, and signed amounts
 * - reads dates like 2026-10-01, 01/10/2026, 01-10-26, 01 Oct 2026, 01-Oct-2026
 * - auto-categorises UPI, EMI, SIP, rent, salary, food apps etc. from the narration
 */

export type ParsedRow = Omit<Transaction, "id">;
export interface ParseResult { rows: ParsedRow[]; skipped: number; errors: string[] }

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");

const ALIASES = {
  date: ["date", "txndate", "transactiondate", "valuedate", "valuedt", "trandate", "postingdate", "txndt", "dateoftransaction", "transactiondatetime", "datetime"],
  amount: ["amount", "amt", "transactionamount", "txnamount", "amountinr", "amountrs", "inramount"],
  debit: ["debit", "debits", "withdrawal", "withdrawals", "withdrawalamt", "withdrawalamount", "debitamount", "debitamt", "dr", "dramount", "withdrawalamountinr", "debitinr", "paidout", "moneyout"],
  credit: ["credit", "credits", "deposit", "deposits", "depositamt", "depositamount", "creditamount", "creditamt", "cr", "cramount", "depositamountinr", "creditinr", "paidin", "moneyin"],
  drcr: ["drcr", "crdr", "debitcredit", "type", "transactiontype", "txntype", "dc", "cd"],
  category: ["category"],
  merchant: ["merchant", "narration", "description", "particulars", "payee", "details", "transactiondetails", "remarks", "transactionremarks", "transactiondescription", "descriptionnarration", "name"],
  method: ["paymentmethod", "mode", "paymentmode", "channel"],
};

function splitter(sample: string): (l: string) => string[] {
  const counts = { ",": 0, ";": 0, "\t": 0, "|": 0 } as Record<string, number>;
  for (const ch of sample) if (ch in counts) counts[ch]++;
  const sep = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  return (l: string) => {
    const out: string[] = []; let cur = "", q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur);
    return out.map((s) => s.trim().replace(/^"|"$/g, "").trim());
  };
}

/** Many Indian banks' ".xls" downloads are really HTML tables. */
function htmlTableToLines(html: string): string[][] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Array.from(doc.querySelectorAll("tr")).map((tr) => Array.from(tr.querySelectorAll("td,th")).map((c) => (c.textContent || "").replace(/\s+/g, " ").trim()));
}

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", sept: "09", oct: "10", nov: "11", dec: "12" };
export function toIso(raw: string): string {
  const s = (raw || "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3,4})[A-Za-z]*[-/., ]+(\d{2,4})/);
  if (m && MONTHS[m[2].toLowerCase()]) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`; }
  m = s.match(/^([A-Za-z]{3,4})[A-Za-z]* (\d{1,2}),? (\d{4})/);
  if (m && MONTHS[m[1].toLowerCase()]) return `${m[3]}-${MONTHS[m[1].toLowerCase()]}-${m[2].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); // Indian order: DD/MM/YYYY
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; const d = +m[1], mo = +m[2]; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return "";
}

const num = (s?: string) => {
  if (!s) return 0;
  const neg = /^\(.*\)$/.test(s.trim()) || /^-/.test(s.trim());
  const v = parseFloat(s.replace(/[^0-9.]/g, "")) || 0;
  return neg ? -v : v;
};

const RULES: [RegExp, string, Transaction["type"]?][] = [
  [/salary|sal cr|payroll|stipend/i, "Salary", "income"],
  [/interest|int\.? ?pd|int cr|sb int/i, "Interest", "income"],
  [/refund|reversal|cashback|rev-/i, "Refund", "income"],
  [/\bsip\b|mutual ?fund|groww|zerodha coin|kuvera|bse ?star|nach.*(mf|amc)|amc\b|icici ?pru|hdfc ?mf|sbi ?mf|nippon|axis ?mf|parag/i, "SIP", "investment"],
  [/zerodha|upstox|angel ?one|dhan\b|5paisa|stock|nse|bse\b/i, "Stocks", "investment"],
  [/ppf|epf|nps\b/i, "PPF/EPF", "investment"],
  [/\bemi\b|loan|bajaj ?fin|home ?credit|ach ?d|nach/i, "EMI"],
  [/rent|nobroker|landlord|pg ?fee|hostel/i, "Rent"],
  [/swiggy ?instamart|blinkit|zepto|bigbasket|dmart|jiomart|grocer|kirana|more ?retail|reliance ?fresh/i, "Groceries"],
  [/swiggy|zomato|restaurant|cafe|hotel|dominos|pizza|kfc|mcdonald|starbucks|burger|eatsure|biryani|bakery/i, "Food & Dining"],
  [/uber|ola\b|rapido|metro|irctc|redbus|apsrtc|tsrtc|ksrtc|fastag|parking/i, "Transport"],
  [/petrol|fuel|hpcl|bpcl|iocl|indian ?oil|shell/i, "Fuel"],
  [/electric|bescom|apspdcl|apepdcl|tsspdcl|msedcl|tneb|water|gas ?bill|bbps|indane|hp ?gas|bharat ?gas/i, "Utilities"],
  [/airtel|jio|vodafone|\bvi\b|bsnl|act ?fibernet|broadband|recharge|dth|tata ?play/i, "Mobile & Internet"],
  [/amazon|flipkart|myntra|ajio|meesho|nykaa|croma|reliance ?digital|decathlon|shopping/i, "Shopping"],
  [/netflix|spotify|hotstar|prime ?video|youtube|bookmyshow|pvr|inox|sonyliv|zee5|gaming|steam/i, "Entertainment"],
  [/pharm|apollo|medplus|1mg|netmeds|hospital|clinic|doctor|diagnostic|practo/i, "Health"],
  [/insurance|lic\b|policy|premium|acko|digit|star ?health/i, "Insurance"],
  [/college|university|school|tuition|fee|udemy|coursera|exam|kl ?university/i, "Education"],
  [/makemytrip|goibibo|indigo|air ?india|vistara|oyo|airbnb|cleartrip|ixigo|booking\.com/i, "Travel"],
  [/salon|naturals|spa|barber|grooming|urban ?company/i, "Personal Care"],
  [/atm|cash ?wdl|cash ?withdrawal|nwd|awd/i, "Others"],
  [/upi|imps|neft|rtgs|gpay|google ?pay|phonepe|paytm|bhim/i, "UPI Transfer"],
];

export function categorise(text: string): { category: string; type?: Transaction["type"] } {
  for (const [re, category, type] of RULES) if (re.test(text)) return { category, type };
  return { category: "Others" };
}

function methodFrom(text: string): string {
  if (/upi|gpay|phonepe|paytm|bhim/i.test(text)) return "UPI";
  if (/nach|ach ?d|si-|standing|auto ?debit|ecs/i.test(text)) return "Auto-debit";
  if (/neft|imps|rtgs/i.test(text)) return "NEFT/IMPS";
  if (/atm|cash/i.test(text)) return "Cash";
  if (/pos|card|visa|mastercard|rupay|ecom/i.test(text)) return "Debit Card";
  if (/netbanking|net banking|inb|ib ?fund/i.test(text)) return "Net Banking";
  return "UPI";
}

/** Pull a readable merchant out of narrations like "UPI/DR/412345678901/SWIGGY/YESB/swiggy@yespay/Payment". */
function merchantFrom(raw: string): string {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return "Imported";
  const parts = s.split(/[/\-|]/).map((p) => p.trim()).filter((p) => p && !/^\d+$/.test(p) && !/^(upi|dr|cr|ach ?d|ach|nach|p2a|p2m|imps|neft|rtgs|mb|ib|payment|pay|transfer|txn|ref|na|yesb|sbin|hdfc|icic|utib|kkbk|pytm|axis|ybl|okaxis|oksbi|okhdfcbank|okicici)$/i.test(p) && !p.includes("@"));
  const best = parts.find((p) => /[a-z]{3,}/i.test(p)) || s;
  return best.length > 40 ? best.slice(0, 40) : best.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function parseStatement(text: string): ParseResult {
  const errors: string[] = [];
  let table: string[][];
  if (/<table|<tr/i.test(text.slice(0, 5000)) && typeof DOMParser !== "undefined") {
    table = htmlTableToLines(text);
  } else {
    const lines = text.replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n").filter((l) => l.trim());
    const split = splitter(lines.slice(0, 40).join("\n"));
    table = lines.map(split);
  }
  if (table.length < 2) return { rows: [], skipped: 0, errors: ["The file looks empty."] };

  // locate the header row within the first 60 lines
  let hi = -1, cols: Record<keyof typeof ALIASES, number> | null = null;
  for (let i = 0; i < Math.min(60, table.length); i++) {
    const head = table[i].map(norm);
    const find = (k: keyof typeof ALIASES) => head.findIndex((h) => ALIASES[k].includes(h));
    const c = { date: find("date"), amount: find("amount"), debit: find("debit"), credit: find("credit"), drcr: find("drcr"), category: find("category"), merchant: find("merchant"), method: find("method") };
    if (c.date >= 0 && (c.amount >= 0 || c.debit >= 0 || c.credit >= 0)) { hi = i; cols = c; break; }
  }
  if (!cols) return { rows: [], skipped: 0, errors: ["Couldn't find a header with a Date column and an Amount (or Debit/Credit) column."] };

  const rows: ParsedRow[] = [];
  let skipped = 0;
  for (const c of table.slice(hi + 1)) {
    const date = toIso(c[cols.date] || "");
    if (!date) { if (c.some((x) => x)) skipped++; continue; }
    const narration = [cols.merchant >= 0 ? c[cols.merchant] : "", ...(cols.merchant < 0 ? c : [])].join(" ");
    let signed: number;
    if (cols.debit >= 0 || cols.credit >= 0) signed = Math.abs(num(c[cols.credit])) - Math.abs(num(c[cols.debit]));
    else {
      signed = num(c[cols.amount]);
      const flag = (cols.drcr >= 0 ? c[cols.drcr] : "") || (c[cols.amount] || "").replace(/[0-9.,₹\s()-]/g, "");
      if (/^(dr|d|debit|withdrawal)\b/i.test(flag.trim())) signed = -Math.abs(signed);
      else if (/^(cr|c|credit|deposit)\b/i.test(flag.trim())) signed = Math.abs(signed);
    }
    const amount = Math.abs(signed);
    if (!amount) { skipped++; continue; }
    const auto = categorise(narration);
    const givenType = (cols.drcr >= 0 ? (c[cols.drcr] || "") : "").toLowerCase();
    let type: Transaction["type"] = (["income", "expense", "investment"].includes(givenType) ? givenType : "") as Transaction["type"];
    if (!type) type = signed > 0 ? (auto.type === "income" ? "income" : auto.type === "investment" ? "investment" : "income") : auto.type === "investment" ? "investment" : "expense";
    // a credit tagged with an expense category (e.g. UPI from a friend) is income; keep the category sensible
    let category = (cols.category >= 0 && c[cols.category]) || auto.category;
    if (type === "income" && !["Salary", "Bonus", "Freelance", "Interest", "Refund", "UPI Transfer"].includes(category)) category = auto.type === "income" ? auto.category : /upi|imps|neft|gpay|phonepe|paytm/i.test(narration) ? "UPI Transfer" : "Others";
    rows.push({
      date, amount, type, category,
      merchant: cols.merchant >= 0 ? merchantFrom(c[cols.merchant] || "") : "Imported",
      payment_method: (cols.method >= 0 && c[cols.method]) || (type === "income" && !/upi|gpay|phonepe|paytm/i.test(narration) ? "NEFT/IMPS" : methodFrom(narration)),
      description: (cols.merchant >= 0 && c[cols.merchant]) ? c[cols.merchant].slice(0, 120) : null,
    });
  }
  if (!rows.length) errors.push("Found the header, but no rows had a readable date and amount.");
  return { rows, skipped, errors };
}

/** Read an uploaded file and say clearly why it can't be imported when it's a format we can't read. */
export async function readStatementFile(file: File): Promise<ParseResult> {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const sig = Array.from(head).map((b) => b.toString(16).padStart(2, "0")).join("");
  if (sig.startsWith("25504446")) {
    const { parsePdfStatement, PdfPasswordError } = await import("./statementPdf");
    const data = await file.arrayBuffer();
    let password: string | undefined;
    for (let attempt = 0; attempt < 4; attempt++) {
      try { return await parsePdfStatement(data.slice(0), password); }
      catch (e) {
        if (!(e instanceof PdfPasswordError)) throw e;
        const p = typeof window !== "undefined" ? window.prompt(`${e.wrong ? "That password didn't work. " : ""}This statement PDF is password-protected. Enter the password your bank gave you (often your customer ID, date of birth like DDMMYYYY, or first 4 letters of your name + DDMM). It stays in your browser.`) : null;
        if (!p) throw new Error("Import cancelled: the PDF needs its password.");
        password = p;
      }
    }
    throw new Error("Too many wrong password attempts.");
  }
  if (sig.startsWith("504b0304")) throw new Error("This is an .xlsx file. Open it in Excel or Google Sheets and save it as CSV, then upload again.");
  if (sig.startsWith("d0cf11e0")) throw new Error("This is an old binary .xls file. Open it in Excel or Google Sheets and save it as CSV, then upload again.");
  return parseStatement(await file.text());
}

/** Drop rows already in the ledger (same date, amount and type), so re-uploading a statement doesn't double count. */
export function dedupe(rows: ParsedRow[], existing: Pick<Transaction, "date" | "amount" | "type">[]): { fresh: ParsedRow[]; dupes: number } {
  const seen = new Map<string, number>();
  for (const t of existing) { const k = `${t.date}|${t.amount}|${t.type}`; seen.set(k, (seen.get(k) || 0) + 1); }
  const fresh: ParsedRow[] = []; let dupes = 0;
  for (const r of rows) { const k = `${r.date}|${r.amount}|${r.type}`; const n = seen.get(k) || 0; if (n > 0) { seen.set(k, n - 1); dupes++; } else fresh.push(r); }
  return { fresh, dupes };
}
