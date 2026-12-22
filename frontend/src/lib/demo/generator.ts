/** Browser port of backend/app/services/seed.py: realistic Indian transactions. */
import type { Transaction, TxType } from "../types";
import { Rng } from "./random";

export interface Persona {
  monthly_income: number;
  annual_hike_pct: number;
  bonus: number;
  monthly_rent: number;
  monthly_emi: number;
  monthly_sip: number;
  discretionary_scale: number;
}

export const DEMO_PERSONA: Persona & Record<string, number | string> = {
  full_name: "Aarav Sharma",
  monthly_income: 135000,
  annual_hike_pct: 10,
  bonus: 240000,
  monthly_rent: 30000,
  monthly_emi: 14500,
  monthly_sip: 18000,
  discretionary_scale: 1,
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

export function generateTransactions(persona: Partial<Persona> = {}, months = 24, seed = 2027, injectAnomalies = true, end = new Date()): Transaction[] {
  const p: Persona = { ...DEMO_PERSONA, ...persona } as Persona;
  const rng = new Rng(seed);
  const endIso = iso(end.getFullYear(), end.getMonth() + 1, end.getDate());
  const s = p.discretionary_scale;
  const tx: Omit<Transaction, "id">[] = [];
  const add = (d: string | null, amount: number, type: TxType, category: string, merchant: string, pm = "UPI", description: string | null = null) => {
    if (!d || d > endIso || amount <= 0) return;
    tx.push({ date: d, amount: Math.round(amount * 100) / 100, type, category, merchant, payment_method: pm, description });
  };
  const day = (y: number, m: number, lo = 1, hi?: number) => {
    const last = daysIn(y, m);
    const h = Math.min(hi ?? last, last);
    return iso(y, m, rng.int(lo, Math.max(lo, h)));
  };

  let income = p.monthly_income;
  let sip = p.monthly_sip;
  const startY = end.getFullYear();
  const startM = end.getMonth() + 1 - (months - 1);
  for (let i = 0; i < months; i++) {
    const abs = startY * 12 + (startM - 1) + i;
    const y = Math.floor(abs / 12);
    const m = (abs % 12) + 1;
    if (i > 0 && m === 4) {
      income *= 1 + p.annual_hike_pct / 100;
      sip *= 1.1;
    }
    add(day(y, m, 1, 1), income * rng.uniform(0.995, 1.005), "income", "Salary", "Employer Payroll", "NEFT/IMPS", "Monthly salary credit");
    if (m === 3 && p.bonus) add(day(y, m, 25, 28), p.bonus * rng.uniform(0.9, 1.1), "income", "Bonus", "Employer Payroll", "NEFT/IMPS", "Annual performance bonus");
    if ([3, 6, 9, 12].includes(m)) add(day(y, m, 28, 31), 900 + rng.next() * 900, "income", "Interest", "SBI Savings Interest", "Net Banking");
    if (rng.next() < 0.18) add(day(y, m, 5, 25), rng.choice([12000, 18000, 25000]) * s, "income", "Freelance", rng.choice(["Upwork", "Toptal Client", "Local Startup"]), "NEFT/IMPS");
    if (rng.next() < 0.25) add(day(y, m, 3, 27), rng.uniform(300, 2500), "income", "Refund", rng.choice(["Amazon Refund", "Flipkart Refund", "Myntra Refund"]));

    if (p.monthly_rent) add(day(y, m, 1, 5), p.monthly_rent, "expense", "Rent", "Landlord - NoBroker Rent", "NEFT/IMPS", "House rent");
    if (p.monthly_emi) add(day(y, m, 5, 5), p.monthly_emi, "expense", "EMI", "HDFC Bank Car Loan", "Auto-debit", "Car loan EMI");
    if (sip) {
      add(day(y, m, 7, 7), Math.round((sip * 0.4) / 100) * 100, "investment", "SIP", "Axis Bluechip Fund SIP", "Auto-debit");
      add(day(y, m, 10, 10), Math.round((sip * 0.45) / 100) * 100, "investment", "SIP", "Parag Parikh Flexi Cap SIP", "Auto-debit");
      add(day(y, m, 12, 12), Math.round((sip * 0.15) / 100) * 100, "investment", "SIP", "Mirae Asset ELSS Tax Saver", "Auto-debit");
    }
    if ([1, 4, 7, 10].includes(m)) add(day(y, m, 15, 20), 12500 * s, "investment", "PPF/EPF", "SBI PPF Account", "Net Banking");
    if (rng.next() < 0.35) add(day(y, m, 2, 27), rng.choice([5000, 8000, 10000, 15000]) * s, "investment", "Stocks", "Zerodha Kite", "Net Banking");
    if ((m === 10 || m === 11) && rng.next() < 0.6) add(day(y, m, 1, 28), 15000 * s, "investment", "Gold", "Sovereign Gold Bond", "Net Banking", "Dhanteras / SGB");

    const summer = [3, 4, 5].includes(m) ? 1.6 : 1;
    add(day(y, m, 8, 14), rng.uniform(900, 1500) * summer, "expense", "Utilities", "BESCOM Electricity");
    add(day(y, m, 8, 14), rng.uniform(300, 520), "expense", "Utilities", "BWSSB Water");
    add(day(y, m, 2, 6), 749, "expense", "Mobile & Internet", "Jio Postpaid", "Auto-debit");
    add(day(y, m, 3, 8), 1050, "expense", "Mobile & Internet", "ACT Fibernet", "Auto-debit");
    add(day(y, m, 14, 16), 649, "expense", "Entertainment", "Netflix", "Credit Card");
    add(day(y, m, 20, 21), 119, "expense", "Entertainment", "Spotify", "Credit Card");
    add(day(y, m, 1, 3), 1999 * Math.min(s, 1.5), "expense", "Health", "Cult.fit Membership", "Credit Card");
    add(day(y, m, 10, 12), 8000 * s, "expense", "UPI Transfer", "Mom - UPI", "UPI", "Monthly support to parents");
    if (m === 6) add(day(y, m, 10, 20), 18500, "expense", "Insurance", "HDFC ERGO Health Insurance", "Net Banking", "Annual health premium");
    if (m === 1) add(day(y, m, 10, 20), 14800, "expense", "Insurance", "ICICI Pru iProtect Term Plan", "Net Banking", "Annual term premium");

    for (let k = rng.int(5, 8); k > 0; k--) add(day(y, m), rng.uniform(400, 2400) * s, "expense", "Groceries", rng.choice(["BigBasket", "Zepto", "Blinkit", "DMart", "Swiggy Instamart", "More Supermarket"]), rng.choice(["UPI", "UPI", "Debit Card"]));
    for (let k = rng.int(8, 13); k > 0; k--) add(day(y, m), rng.uniform(180, 700) * s, "expense", "Food & Dining", rng.choice(["Swiggy", "Zomato", "Swiggy", "Zomato", "Chai Point", "Starbucks", "Third Wave Coffee"]));
    for (let k = rng.int(1, 2); k > 0; k--) add(day(y, m), rng.uniform(1200, 3200) * s, "expense", "Food & Dining", rng.choice(["Truffles", "Toit Brewpub", "Meghana Foods", "Social", "Barbeque Nation"]), rng.choice(["UPI", "Credit Card"]));
    for (let k = rng.int(10, 18); k > 0; k--) add(day(y, m), rng.uniform(70, 420), "expense", "Transport", rng.choice(["Uber", "Ola", "Rapido", "Namma Metro", "Uber"]));
    for (let k = rng.int(2, 3); k > 0; k--) add(day(y, m), rng.uniform(1500, 2600), "expense", "Fuel", rng.choice(["Indian Oil", "HP Petrol Pump", "Bharat Petroleum"]), rng.choice(["UPI", "Credit Card"]));
    const festive = m === 10 || m === 11 ? 1.8 : 1;
    for (let k = rng.int(1, 4); k > 0; k--) add(day(y, m), rng.uniform(400, 3200) * s * festive, "expense", "Shopping", rng.choice(["Amazon", "Flipkart", "Myntra", "Ajio", "Nykaa", "Decathlon"]), rng.choice(["Credit Card", "UPI"]));
    for (let k = rng.int(0, 2); k > 0; k--) add(day(y, m), rng.uniform(350, 1300) * s, "expense", "Entertainment", rng.choice(["BookMyShow", "PVR INOX", "Steam"]));
    if (rng.next() < 0.7) add(day(y, m), rng.uniform(250, 1600), "expense", "Health", rng.choice(["Apollo Pharmacy", "PharmEasy", "1mg"]));
    if (rng.next() < 0.6) add(day(y, m), rng.uniform(350, 1600) * s, "expense", "Personal Care", rng.choice(["Urban Company", "Naturals Salon", "Nykaa"]));
    for (let k = rng.int(1, 4); k > 0; k--) add(day(y, m), rng.choice([200, 500, 750, 1000, 1500, 2000]), "expense", "UPI Transfer", rng.choice(["Rohan - UPI", "Priya - UPI", "Karthik - UPI", "Sneha - UPI"]), "UPI", "Split bill");
    if (m === 5 || m === 12 || rng.next() < 0.12) add(day(y, m), rng.uniform(4500, 16000) * s, "expense", "Travel", rng.choice(["MakeMyTrip", "IndiGo", "IRCTC", "Goibibo", "OYO"]), rng.choice(["Credit Card", "UPI"]));
    if ([8, 10, 11].includes(m)) add(day(y, m), rng.uniform(1500, 7000) * s, "expense", "Gifts & Festivals", rng.choice(["Diwali Shopping", "Rakhi Gifts", "Tanishq", "FNP Gifts"]));
    if (rng.next() < 0.15) add(day(y, m), rng.choice([499, 3299, 8999]), "expense", "Education", rng.choice(["Udemy", "Coursera", "Scaler"]), "Credit Card");
  }

  if (injectAnomalies && months >= 6) {
    const mAgo = (k: number) => {
      const a = end.getFullYear() * 12 + end.getMonth() - k;
      return [Math.floor(a / 12), (a % 12) + 1] as const;
    };
    const [y3, m3] = mAgo(3);
    const [y2, m2] = mAgo(2);
    const [y1, m1] = mAgo(1);
    add(iso(y3, m3, 17), 84999, "expense", "Shopping", "Croma Electronics", "Credit Card", "MacBook purchase");
    add(iso(y2, m2, 9), 1486, "expense", "Food & Dining", "Swiggy", "UPI", "Order #48213");
    add(iso(y2, m2, 9), 1486, "expense", "Food & Dining", "Swiggy", "UPI", "Order #48213 (repeat)");
    add(iso(y1, m1, 22), 45000, "expense", "UPI Transfer", "QuickCash Loans", "UPI", "Unknown collect request");
    add(iso(y2, m2, 27), 9800, "expense", "Food & Dining", "The Leela Palace", "Credit Card", "Dinner");
    add(iso(y1, m1, 3), 3450, "expense", "Transport", "Uber", "UPI", "Airport ride (surge)");
    add(iso(end.getFullYear(), end.getMonth() + 1, Math.min(end.getDate(), 4)), 12999, "expense", "Entertainment", "Unknown OTT Bundle", "Credit Card", "Auto-renew");
  }

  tx.sort((a, b) => a.date.localeCompare(b.date));
  return tx.map((t, i) => ({ ...t, id: i + 1, is_anomaly: false, anomaly_score: 0, anomaly_reason: null }));
}

export function personaFromProfile(p: { monthly_income: number; monthly_expenses: number; monthly_rent: number; monthly_emi: number; monthly_sip: number; salary_growth_pct: number; occupation?: string }): Partial<Persona> {
  const inc = p.monthly_income || 60000;
  const other = p.monthly_expenses || inc * 0.35;
  return {
    monthly_income: inc,
    bonus: (p.occupation ?? "Salaried") === "Salaried" ? inc * 1.2 : 0,
    monthly_rent: p.monthly_rent || 0,
    monthly_emi: p.monthly_emi || 0,
    monthly_sip: p.monthly_sip || 0,
    discretionary_scale: Math.max(0.25, Math.min(other / 42000, 3)),
    annual_hike_pct: p.salary_growth_pct || 8,
  };
}
