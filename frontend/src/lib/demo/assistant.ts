/** Browser port of the rule-based, data-grounded assistant (backend/app/ml/assistant.py). */
import { inr, inrCompact, inrWords, parseAmount } from "../format";
import type { AnomalyList, ChatResponse, Forecast, Goal, HealthScore, RiskResult } from "../types";
import { Snapshot, netWorth, savingsRate } from "./engine";

export const SUGGESTIONS = [
  "Where am I overspending this month?",
  "How can I improve my financial health score?",
  "Can I afford a ₹12 lakh car?",
  "When will I become a crorepati?",
  "How much should I invest in SIPs?",
  "How can I save tax under 80C?",
  "Any unusual transactions recently?",
  "Is my emergency fund enough?",
];

const INTENTS: [string, RegExp[]][] = [
  ["greeting", [/\b(hi|hello|hey|namaste)\b/]],
  ["tax", [/\btax/, /80c/, /80d/, /regime/, /\bitr\b/, /elss/, /\bnps\b/]],
  ["anomaly", [/anomal/, /unusual/, /suspicious/, /fraud/, /strange/, /weird/]],
  ["health", [/health score/, /financial health/, /\bscore\b/, /how am i doing/, /doing financially/]],
  ["forecast", [/forecast/, /future/, /crore/, /crorepati/, /net worth in/, /years from now/, /time machine/, /wealth/]],
  ["afford", [/afford/, /can i buy/, /should i buy/, /purchase/, /\bbuy\b/, /\bcar\b/, /iphone/, /house/, /\bloan\b/]],
  ["emergency", [/emergency/, /rainy day/, /job loss/, /layoff/]],
  ["goals", [/\bgoal/, /target/, /retire/, /wedding/, /education/]],
  ["debt", [/\bemi\b/, /debt/, /prepay/, /credit card/]],
  ["insurance", [/insurance/, /term plan/, /health cover/]],
  ["investment", [/invest/, /\bsip\b/, /mutual fund/, /stock/, /portfolio/, /allocation/, /equity/, /index/]],
  ["savings", [/sav(e|ing)/, /\bcut\b/, /reduce/, /frugal/]],
  ["spending", [/spend/, /spent/, /expense/, /where.*money/, /categor/, /budget/, /overspend/]],
];

export function classify(msg: string): string {
  const m = msg.toLowerCase();
  const scores = INTENTS.map(([k, ps]) => [k, ps.filter((p) => p.test(m)).length] as [string, number]);
  if (scores[0][1] && scores.slice(1).some(([, v]) => v)) scores[0][1] = 0;
  let best: [string, number] = ["general", 0];
  for (const sc of scores) if (sc[1] > best[1]) best = sc;
  return best[0];
}

export interface AssistantCtx { s: Snapshot; health: HealthScore; anomalies: AnomalyList; goals: Goal[]; risk: RiskResult | null; forecast: Forecast | null }

function analystCore(msg: string, c: AssistantCtx): { intent: string; text: string } {
  const intent = classify(msg);
  const { s, health: h } = c;
  const inc = Math.max(s.monthly_income, 1);
  let text = "";
  switch (intent) {
    case "greeting":
      text = `Namaste! 👋 I'm your finVerse AI assistant. Your health score is **${h.score.toFixed(0)}/100** and you're saving **${(savingsRate(s) * 100).toFixed(0)}%** of your income. Ask me about spending, goals, taxes, or what-if scenarios.`;
      break;
    case "spending": {
      const cats = s.categories;
      const lines = cats.slice(0, 5).map(([k, v]) => `- **${k}**: ${inr(v)}/month (${((v / inc) * 100).toFixed(0)}% of income)`);
      const disc = cats.filter(([k]) => ["Food & Dining", "Shopping", "Entertainment", "Travel", "Personal Care"].includes(k));
      text = `Here's where your money goes on average (last 6 months):\n\n${lines.join("\n")}\n\nTotal spending: **${inr(s.monthly_expenses)}/month** vs income **${inr(s.monthly_income)}**.`;
      if (disc.length) {
        const [k, v] = disc.reduce((a, b) => (b[1] > a[1] ? b : a));
        text += `\n\n💡 **${k}** is your biggest discretionary bucket. Cutting it by 20% frees **${inr(v * 0.2)}/month**, or about **${inrCompact(v * 0.2 * 12)}/year**, which invested in a SIP at 12% for 10 years grows to **${inrCompact(v * 0.2 * 230)}**.`;
      }
      break;
    }
    case "savings": {
      const cur = s.monthly_income - s.monthly_expenses;
      const gap = Math.max(0.3 * inc - cur, 0);
      text = `You're saving **${inr(cur)}/month (${(savingsRate(s) * 100).toFixed(0)}%)**. ${gap > 0 ? `To reach a 30% savings rate you need **${inr(gap)}** more each month.` : "That's above the 30% benchmark. Excellent!"}\n\nQuick wins:\n- Move subscriptions to annual plans and cancel unused OTT apps\n- Set a weekly UPI limit for food delivery\n- Auto-debit SIPs on salary day (pay yourself first)\n- Use the 48-hour rule for purchases above ₹5,000`;
      break;
    }
    case "afford": {
      const amt = parseAmount(msg);
      if (!amt) { text = "Tell me the price, e.g. *“Can I afford a ₹12 lakh car?”*, and I'll check it against your cash, surplus and emergency fund."; break; }
      const surplus = s.monthly_income - s.monthly_expenses - s.monthly_investment;
      const efNeed = 6 * s.monthly_essentials;
      const free = Math.max(s.liquid_savings - efNeed, 0);
      const r = 0.09 / 12;
      const emi = (amt * 0.8 * r) / (1 - (1 + r) ** -60);
      const dti = (s.monthly_emi + emi) / inc;
      if (amt <= free) text = `✅ **Yes.** You can pay ${inrCompact(amt)} from savings and still keep a 6-month emergency fund (${inrCompact(efNeed)}).`;
      else if (dti <= 0.35 && emi <= surplus) text = `🟡 **Yes, with a loan.** With 20% down (${inrCompact(amt * 0.2)}) and a 5-year loan at 9%, the EMI is about **${inr(emi)}/month**, taking EMIs to **${(dti * 100).toFixed(0)}%** of income (keep it under 35%).`;
      else {
        const months = surplus > 0 ? Math.ceil(Math.max(amt * 0.2 - free, 0) / surplus) : null;
        text = `🔴 **Not yet.** The EMI (~${inr(emi)}) would push EMIs to **${(dti * 100).toFixed(0)}%** of income or exceed your surplus of ${inr(surplus)}.${months ? ` Save for about **${months} months** for a bigger down payment.` : ""}`;
      }
      text += "\n\nTry the **What-If Simulator** with this EMI to see the 10-year impact on your net worth.";
      break;
    }
    case "investment": {
      const ideal = 0.2 * inc;
      text = `You invest **${inr(s.monthly_investment)}/month** (${((s.monthly_investment / inc) * 100).toFixed(0)}% of income). ${s.monthly_investment < ideal ? `A good target is at least **${inr(ideal)}** (20%).` : "That beats the 20% benchmark."}`;
      if (c.risk) text += `\n\nFor your **${c.risk.profile}** profile, a suggested mix: ${c.risk.allocation.slice(0, 4).map((a) => `${a.asset} ${a.pct}%`).join(", ")}.`;
      const sip = Math.max(s.monthly_investment, ideal);
      const fv = sip * (((1 + 0.01) ** 180 - 1) / 0.01);
      text += `\n\n📈 ${inr(sip)}/month at 12% for 15 years ≈ **${inrCompact(fv)}**. With a 10% annual step-up it is roughly **${inrCompact(fv * 1.75)}**.`;
      break;
    }
    case "emergency": {
      const m = s.liquid_savings / Math.max(s.monthly_essentials, 1);
      const need = Math.max(6 * s.monthly_essentials - s.liquid_savings, 0);
      text = `Your liquid savings of **${inrCompact(s.liquid_savings)}** cover **${m.toFixed(1)} months** of essential expenses (${inr(s.monthly_essentials)}/month). ${need > 0 ? `Add **${inrCompact(need)}** to reach the 6-month benchmark. A liquid fund or sweep-in FD is ideal.` : "You're above the 6-month benchmark. Consider moving the excess into investments."}`;
      break;
    }
    case "tax":
      text = `Tax-saving moves for salaried Indians (old regime):\n\n- **80C (₹1.5L)**: ELSS SIP (3-yr lock-in), PPF, EPF/VPF, term insurance, home-loan principal\n- **80CCD(1B) (₹50K extra)**: NPS Tier-1\n- **80D (₹25K–₹75K)**: health insurance for self & parents\n- **HRA / 24(b)**: rent receipts and home-loan interest up to ₹2L\n\nAt the 30% slab, maxing 80C + NPS saves up to **₹62,400** in tax. Compare against the new regime before filing.`;
      break;
    case "health": {
      const lines = [...h.factors].sort((a, b) => a.contribution - b.contribution).map((f) => `- ${f.label}: ${f.display_value} (${f.contribution >= 0 ? "+" : ""}${f.contribution.toFixed(1)} pts)`);
      text = `Your Financial Health Score is **${h.score.toFixed(0)}/100 · ${h.label}**.\n\nFactor contributions vs a 50-point baseline:\n${lines.join("\n")}${h.tips.length ? `\n\nTo improve:\n${h.tips.slice(0, 2).map((t) => `- ${t.text}`).join("\n")}` : ""}`;
      break;
    }
    case "goals":
      text = c.goals.length
        ? `Your goals at a glance:\n\n${c.goals.map((g) => `- **${g.name}**: ${(g.progress * 100).toFixed(0)}% funded, ${(g.feasibility * 100).toFixed(0)}% probability, needs ~${inr(g.required_monthly)}/month`).join("\n")}`
        : "You haven't set any goals yet. Add one (home down payment, car, wedding, retirement) on the **Goals** page and I'll compute its success probability.";
      break;
    case "anomaly":
      text = c.anomalies.count
        ? `I flagged **${c.anomalies.count}** unusual transactions. The most notable:\n\n${c.anomalies.items.slice(0, 4).map((a) => `- **${a.merchant}** · ${inr(a.amount)} on ${a.date}: ${a.anomaly_reason}`).join("\n")}\n\nReview them on the **Anomalies** page and mark legitimate ones as normal.`
        : "No unusual transactions right now. Your spending patterns look consistent. ✅";
      break;
    case "forecast": {
      const f = c.forecast;
      if (!f) { text = "Open the Financial Time Machine to see your projected wealth."; break; }
      const crore = f.milestones.find((m) => m.amount === 1e7 && m.type === "wealth");
      const y10 = f.years[Math.min(9, f.years.length - 1)];
      text = `${f.summary}\n\nIn 10 years: median **${inrCompact(y10.p50)}** (range ${inrCompact(y10.p10)} – ${inrCompact(y10.p90)}).${crore ? `\n\n🎯 At your current pace you cross **₹1 crore in about ${crore.year.toFixed(0)} years** (age ${crore.age}).` : ""}\n\nOpen the **Financial Time Machine** to scrub through the years.`;
      break;
    }
    case "debt": {
      const dti = s.monthly_emi / inc;
      text = `Your EMIs total **${inr(s.monthly_emi)}/month (${(dti * 100).toFixed(0)}% of income)** with outstanding debt of **${inrCompact(s.debt)}**. ${dti < 0.15 ? "That's healthy (under 15%)." : "Aim to bring it under 15-20%. Prepay the highest-rate loan with bonuses, and never revolve credit-card dues (36%+ interest)."}`;
      break;
    }
    case "insurance":
      text = `Rule of thumb: term cover of about **${inrCompact(s.monthly_income * 144)}** (12x annual income) if anyone depends on you, plus a **₹10–15 lakh** family-floater health policy with a super top-up. Keep insurance and investments separate.`;
      break;
    default:
      text = `Here's a snapshot: income **${inr(s.monthly_income)}**, spending **${inr(s.monthly_expenses)}**, investing **${inr(s.monthly_investment)}** per month, net worth **${inrCompact(netWorth(s))}**. Ask me about spending, savings, goals, tax, investments, or try *“Can I afford a ₹10 lakh car?”*`;
  }
  return { intent, text };
}

// ------------------------------------------------------------------ audience-aware answers
export type AssistantMode = "simple" | "analyst" | "executive";

export const SUGGESTIONS_BY_MODE: Record<AssistantMode, string[]> = {
  simple: ["Am I saving enough?", "Where does my money go?", "Can I afford a ₹12 lakh car?", "Is my safety net big enough?", "How do I save tax?", "Is gold a good buy right now?"],
  analyst: ["Break down my spending by category", "Decompose my health score", "Can I afford a ₹12 lakh car?", "What's my 10-year forecast range?", "How should I allocate my SIPs?", "How did Nifty close today, and why?"],
  executive: ["Give me the one-line summary", "What are my top decisions?", "Can I afford a ₹12 lakh car?", "What's my 10-year wealth outlook?", "How exposed am I to a job loss?", "Should I buy Reliance shares now?"],
};

const pct0 = (x: number) => `${Math.round(x * 100)}`;

function simpleAnswer(intent: string, msg: string, c: AssistantCtx): string | null {
  const { s, health: h } = c;
  const inc = Math.max(s.monthly_income, 1);
  const kept = s.monthly_income - s.monthly_expenses;
  const per100 = Math.max(Math.round((kept / inc) * 100), 0);
  const ef = s.liquid_savings / Math.max(s.monthly_essentials, 1);
  switch (intent) {
    case "greeting":
    case "general":
      return `Hi! Here's the short version: you earn about **${inrWords(s.monthly_income)}** a month and keep **₹${per100} of every ₹100**. Your money health is **${Math.round(h.score)} out of 100** (${h.score >= 80 ? "great" : h.score >= 65 ? "good" : h.score >= 50 ? "okay" : "needs attention"}).\n\nAsk me anything, like *"Am I saving enough?"* or *"Can I afford a car?"*`;
    case "savings":
      return per100 >= 30
        ? `**Yes, you're saving well.** You keep ₹${per100} of every ₹100 you earn. A good target is ₹30, and you're there.\n\n**Next step:** when your salary goes up, raise your monthly investment by the same %.`
        : `**You're saving ₹${per100} of every ₹100.** A good target is ₹30.\n\nTo get there, try to keep **${inrWords(Math.max(0.3 * inc - kept, 0))} more** each month. Eating out and shopping are usually the easiest places to cut.\n\n**Next step:** set up an automatic transfer to savings on salary day.`;
    case "spending": {
      const top = s.categories.slice(0, 3);
      return `Here's where most of your money goes each month:\n\n${top.map(([k, v]) => `- **${k}**: about ${inrWords(v)} (₹${Math.round((v / inc) * 100)} of every ₹100 you earn)`).join("\n")}\n\nIn total you spend about **${inrWords(s.monthly_expenses)}** a month and earn **${inrWords(s.monthly_income)}**.`;
    }
    case "afford": {
      const amt = parseAmount(msg);
      if (!amt) return "Tell me the price, like *\"Can I afford a ₹12 lakh car?\"*, and I'll give you a straight yes or no.";
      const surplus = s.monthly_income - s.monthly_expenses - s.monthly_investment;
      const free = Math.max(s.liquid_savings - 6 * s.monthly_essentials, 0);
      const r = 0.09 / 12;
      const emi = (amt * 0.8 * r) / (1 - (1 + r) ** -60);
      const dti = (s.monthly_emi + emi) / inc;
      if (amt <= free) return `**Yes, you can.** You could pay ${inrWords(amt)} from your savings and still have 6 months of bills saved for emergencies.`;
      if (dti <= 0.35 && emi <= surplus) return `**Yes, with a loan.** If you pay ${inrWords(amt * 0.2)} upfront and take a 5-year loan, you'd pay about **${inrWords(emi)} a month**. That's affordable for you.\n\n**Tip:** a bigger upfront payment means a smaller monthly payment.`;
      return `**Not yet.** The monthly loan payment (about ${inrWords(emi)}) would be too much right now. Saving for a few more months for a bigger upfront payment would make it comfortable.`;
    }
    case "emergency":
      return ef >= 6
        ? `**Yes, your safety net is strong.** Your savings could pay your essential bills for about **${ef.toFixed(1)} months** if your income stopped. 6 months is the goal, and you're past it.`
        : `**Your safety net covers ${ef.toFixed(1)} months** of essential bills. The goal is 6 months.\n\nTry to add **${inrWords(Math.max(6 * s.monthly_essentials - s.liquid_savings, 0))}** to your savings. Keep it somewhere you can reach quickly, like a savings account or FD.`;
    case "investment":
      return `You invest about **${inrWords(s.monthly_investment)}** a month (₹${Math.round((s.monthly_investment / inc) * 100)} of every ₹100 you earn). ${s.monthly_investment >= 0.2 * inc ? "That's a healthy amount." : `A good target is ₹20 of every ₹100, about ${inrWords(0.2 * inc)} a month.`}\n\nIf you keep investing ${inrWords(Math.max(s.monthly_investment, 0.2 * inc))} a month for 15 years, it could grow to roughly **${inrWords(Math.max(s.monthly_investment, 0.2 * inc) * (((1.01) ** 180 - 1) / 0.01))}**.`;
    case "health":
      return `Your money health is **${Math.round(h.score)} out of 100**. ${h.tips.length ? `The most helpful thing you can do: ${h.tips[0].text}` : "You're doing well on every habit we check."}`;
    case "tax":
      return `Simple ways to pay less tax (old tax regime):\n\n- Invest up to ₹1.5 lakh a year in things like **ELSS funds, PPF** or your **EPF**\n- Put up to ₹50,000 extra in **NPS**\n- Buy **health insurance** for yourself and your parents\n\nCheck with your employer or a tax advisor which tax regime suits you better before filing.`;
    case "goals":
      return c.goals.length ? `Here's how your goals look:\n\n${c.goals.map((g) => `- **${g.name}**: ${g.feasibility >= 0.7 ? "likely ✓" : g.feasibility >= 0.4 ? "maybe" : "unlikely right now"}${g.required_monthly > g.monthly_contribution ? `. Save ${inrWords(g.required_monthly - g.monthly_contribution)} more a month to be safe.` : ". You're saving enough."}`).join("\n")}` : "You haven't added any goals yet. Add one on the **My goals** page and I'll tell you if you're on track.";
    case "anomaly":
      return c.anomalies.count ? `I found **${c.anomalies.count} payment${c.anomalies.count > 1 ? "s" : ""}** that look different from your usual spending. The biggest is **${inrWords(c.anomalies.items[0].amount)} at ${c.anomalies.items[0].merchant}**.\n\nHave a quick look on the **Unusual payments** page. If you don't recognise one, call your bank.` : "Nothing unusual. Your payments look normal. ✅";
    case "forecast": {
      const f = c.forecast;
      if (!f) return "Open **Future you** to see how your money could grow.";
      const y10 = f.years[Math.min(9, f.years.length - 1)];
      const crore = f.milestones.find((m) => m.amount === 1e7 && m.type === "wealth");
      return `If you keep going like this, in 10 years you'll most likely have about **${inrWords(y10.p50)}**.${crore ? ` You could cross **₹1 crore in about ${crore.year.toFixed(0)} years**.` : ""}\n\nThis is an estimate. The future could be better or worse.`;
    }
    case "debt":
      return `Your loan payments are about **${inrWords(s.monthly_emi)} a month**, or ₹${Math.round((s.monthly_emi / inc) * 100)} of every ₹100 you earn. ${s.monthly_emi / inc < 0.15 ? "That's comfortable." : "Try to bring it under ₹15. Use bonuses to pay off the costliest loan first, and always clear credit-card bills in full."}`;
    case "insurance":
      return `Two simple rules:\n\n- If anyone depends on your income, get **term life insurance** of about ${inrWords(s.monthly_income * 144)} (12 times your yearly pay)\n- Have **health insurance** of ₹10–15 lakh for your family\n\nKeep insurance and investing separate.`;
  }
  return null;
}

function executiveAnswer(intent: string, msg: string, c: AssistantCtx): string | null {
  const { s, health: h } = c;
  const inc = Math.max(s.monthly_income, 1);
  const nw = netWorth(s);
  const sr = savingsRate(s);
  const ef = s.liquid_savings / Math.max(s.monthly_essentials, 1);
  const y10 = c.forecast?.years[Math.min(9, (c.forecast?.years.length ?? 1) - 1)];
  const ret = (c.risk?.expected_return_pct ?? 10.5) / 100;
  switch (intent) {
    case "greeting":
    case "general":
    case "health":
      return `**Bottom line:** net worth ${inrCompact(nw)}, savings rate ${pct0(sr)}%, health ${Math.round(h.score)}/100 (${h.label}).\n\n- **Liquidity:** ${ef.toFixed(1)} months of essentials (${ef >= 6 ? "above" : "below"} 6-month policy)\n- **Leverage:** ${pct0(s.monthly_emi / inc)}% DTI, ${inrCompact(s.debt)} outstanding\n${y10 ? `- **10-yr base case:** ${inrCompact(y10.p50)} (range ${inrCompact(y10.p10)} – ${inrCompact(y10.p90)})\n` : ""}\n**Decision:** ${h.tips[0] ? h.tips[0].text : "Maintain course; index SIPs to income."}`;
    case "afford": {
      const amt = parseAmount(msg);
      if (!amt) return "State the ticket size (e.g. *₹12 lakh car*) for a go / no-go.";
      const free = Math.max(s.liquid_savings - 6 * s.monthly_essentials, 0);
      const surplus = s.monthly_income - s.monthly_expenses - s.monthly_investment;
      const r = 0.09 / 12;
      const emi = (amt * 0.8 * r) / (1 - (1 + r) ** -60);
      const dti = (s.monthly_emi + emi) / inc;
      const opp = amt * ((1 + ret) ** 10 - 1);
      const verdict = amt <= free ? "**Go: fund from surplus cash.**" : dti <= 0.35 && emi <= surplus ? "**Go with financing.**" : "**No-go for now.**";
      return `${verdict}\n\n- Ticket: ${inrCompact(amt)} · deployable cash above buffer: ${inrCompact(free)}\n- Financed (80%, 5y @ 9%): EMI ${inrCompact(emi)}/mo → DTI ${pct0(dti)}%\n- 10-yr opportunity cost at ${(ret * 100).toFixed(1)}%: **${inrCompact(opp)}**`;
    }
    case "forecast":
      return y10 ? `**10-year outlook:** base ${inrCompact(y10.p50)}, downside ${inrCompact(y10.p10)}, upside ${inrCompact(y10.p90)}.\n\n- Contributions over the period: ${inrCompact(y10.contributions)}\n- Mandate: ${c.forecast!.assumptions.risk_profile}, ${c.forecast!.assumptions.expected_return_pct.toFixed(1)}% expected\n\n**Lever:** a 10% annual SIP step-up is the highest-impact controllable input.` : null;
    case "emergency":
      return `**Liquidity: ${ef.toFixed(1)} months** of essential burn (${inrCompact(s.liquid_savings)}).\n\n${ef >= 6 ? `Excess above the 6-month buffer: **${inrCompact(s.liquid_savings - 6 * s.monthly_essentials)}**, deployable.` : `Shortfall vs policy: **${inrCompact(6 * s.monthly_essentials - s.liquid_savings)}**. Build before adding risk.`}\n\nA 6-month income shock is ${ef >= 6 ? "absorbed without asset sales" : "likely to force asset sales"}.`;
    case "spending":
    case "savings": {
      const disc = s.categories.filter(([k]) => ["Food & Dining", "Shopping", "Entertainment", "Travel", "Personal Care"].includes(k)).reduce((a, [, v]) => a + v, 0);
      return `**Burn ${inrCompact(s.monthly_expenses)}/mo vs income ${inrCompact(s.monthly_income)}** (savings rate ${pct0(sr)}%).\n\n- Top lines: ${s.categories.slice(0, 3).map(([k, v]) => `${k} ${inrCompact(v)}`).join(", ")}\n- Discretionary: ${inrCompact(disc)}/mo\n\n**Decision:** a 15% discretionary trim redeployed to SIPs ≈ **${inrCompact(disc * 0.15 * (((1 + ret / 12) ** 120 - 1) / (ret / 12)))}** in 10 years.`;
    }
    case "anomaly":
      return c.anomalies.count ? `**${c.anomalies.count} exceptions, ${inrCompact(c.anomalies.total_flagged_amount)} at stake.**\n\n${c.anomalies.items.slice(0, 3).map((a) => `- ${a.merchant}: ${inrCompact(a.amount)} (${a.severity})`).join("\n")}\n\n**Action:** sign off or escalate in Exceptions.` : "**No open exceptions.**";
    case "goals": {
      const short = c.goals.reduce((a, g) => a + Math.max(g.required_monthly - g.monthly_contribution, 0), 0);
      return c.goals.length ? `**${c.goals.filter((g) => g.status === "on_track").length} of ${c.goals.length} objectives on track.** Funding gap: **${inrCompact(short)}/mo**.\n\n${c.goals.map((g) => `- ${g.name}: ${pct0(g.feasibility)}% confidence, ${pct0(g.progress)}% funded`).join("\n")}` : "No objectives defined.";
    }
    case "investment":
      return `**Deployment ${inrCompact(s.monthly_investment)}/mo (${pct0(s.monthly_investment / inc)}% of income).**${c.risk ? `\n\n- Mandate: ${c.risk.profile}, ${c.risk.expected_return_pct}% E[r], ${c.risk.expected_volatility_pct}% σ\n- Mix: ${c.risk.allocation.slice(0, 3).map((a) => `${a.asset} ${a.pct}%`).join(", ")}` : ""}\n\n**Decision:** index contributions to income (10% step-up).`;
    case "debt":
      return `**Leverage: ${pct0(s.monthly_emi / inc)}% DTI, ${inrCompact(s.debt)} outstanding.** ${s.monthly_emi / inc < 0.15 ? "Within policy." : "Above 15% policy. Prepay highest-cost facility from surplus."}`;
  }
  return null;
}

function analystAnswer(text: string, intent: string, c: AssistantCtx): string {
  const { s, health: h } = c;
  const inc = Math.max(s.monthly_income, 1);
  const metrics = [
    `income ${inr(s.monthly_income)}`, `expense ${inr(s.monthly_expenses)}`, `savings rate ${(savingsRate(s) * 100).toFixed(1)}%`,
    `DTI ${((s.monthly_emi / inc) * 100).toFixed(1)}%`, `runway ${(s.liquid_savings / Math.max(s.monthly_essentials, 1)).toFixed(2)} mo`, `health ${h.score.toFixed(1)}`,
  ];
  return `${text}\n\n*Inputs used (6-mo trailing):* ${metrics.join(" · ")}. *Intent:* \`${intent}\`.`;
}

export function answer(msg: string, c: AssistantCtx, mode: AssistantMode = "analyst"): ChatResponse {
  const { intent, text } = analystCore(msg, c);
  let out = text;
  if (mode === "simple") out = simpleAnswer(intent, msg, c) ?? text;
  else if (mode === "executive") out = executiveAnswer(intent, msg, c) ?? text;
  else out = analystAnswer(text, intent, c);
  const pool = SUGGESTIONS_BY_MODE[mode];
  return { answer: out, intent, sources: ["your transactions", "health score", "knowledge base"], suggestions: pool.filter((q) => classify(q) !== intent).slice(0, 3), engine: `rules (demo · ${mode})` };
}
