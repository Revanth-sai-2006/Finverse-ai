import type { Metadata } from "next";
import Link from "next/link";
import { B, Bullets, LegalLayout, type LegalSection } from "@/components/legal/LegalLayout";

export const metadata: Metadata = { title: "Privacy Policy", description: "How finVerse AI collects, uses, stores and deletes your personal data, in plain English, under India's Digital Personal Data Protection Act, 2023." };

const sections: LegalSection[] = [
  { id: "who", title: "Who we are", body: <>
    <p>finVerse AI (&ldquo;finVerse&rdquo;, &ldquo;we&rdquo;) is a personal financial planning app built as an academic project at KL University by Vedantam Revanth Sai and Dasari Navya Sri. For your account data we act as the <B>Data Fiduciary</B> under India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act). You are the <B>Data Principal</B>.</p>
  </> },
  { id: "collect", title: "What we store", body: <>
    <p>When you create an account, we store:</p>
    <Bullets items={[
      <><B>Your name and email address</B>, to identify your account and sign you in.</>,
      <><B>A hash of your password</B>, created with scrypt and a random salt. We never store or see your password in plain text.</>,
      <><B>The financial details you enter</B>: your profile (age, city, income, expenses, savings, investments, loans), goals and risk-profile answers.</>,
      <><B>Your transactions</B>, including the ones you add by hand and the ones extracted from bank statements you import.</>,
    ]} />
    <p>This data is synced to the <B>Zoho Catalyst Data Store, hosted in India</B>, so it is available on any device you sign in from. A copy is also kept in your browser&apos;s local storage on devices where you are signed in.</p>
  </> },
  { id: "not-stored", title: "What we do not store", body: <>
    <Bullets items={[
      <><B>Your bank statement files.</B> PDF and CSV statements are read inside your browser. The file never leaves your device.</>,
      <><B>Statement PDF passwords.</B> They are used only in your browser to open the file and are then discarded.</>,
      <>Only the <B>parsed transactions</B> (date, amount, merchant, category, payment method) are saved to your account.</>,
      <>We do not ask for, and do not store, bank logins, card numbers, Aadhaar or PAN.</>,
    ]} />
    <p>The sample (demo) workspace is stored only in your browser and is never sent to our servers.</p>
  </> },
  { id: "purpose", title: "Why we use it", body: <>
    <p>We process your data only to provide the finVerse service you asked for:</p>
    <Bullets items={["Signing you in and syncing your data across devices.", "Calculating your dashboard, financial health score, forecasts, goal plans, risk profile and unusual-transaction alerts.", "Answering your questions in the AI analyst.", "Keeping the service secure, for example rate-limiting sign-in attempts."]} />
    <p>We do not sell your data, use it for advertising, or share it with anyone for their own purposes.</p>
  </> },
  { id: "ai", title: "The AI analyst and Google Gemini", body: <>
    <p>When you ask the AI analyst a question, finVerse sends your question, the recent conversation and a <B>summary of your finances</B> (for example monthly income and expenses, savings rate, net worth, top spending categories, goals and health score) to <B>Google Gemini</B> to generate an answer. It may also use Google Search for current market information.</p>
    <p>Your name, email, password and full transaction list are not part of that summary. If you upload a statement in the analyst, a short summary of that statement is sent. If you prefer not to share this summary, simply don&apos;t use the AI analyst; the rest of finVerse works without it.</p>
  </> },
  { id: "consent", title: "Your consent", body: <>
    <p>We process your personal data on the basis of the consent you give when you create an account, and again the first time you import a bank statement. You can <B>withdraw your consent at any time</B> by deleting your account in Settings. Withdrawing consent stops all further processing; it does not affect processing that happened before.</p>
  </> },
  { id: "retention", title: "How long we keep it", body: <>
    <p>We keep your account data <B>until you delete your account</B>. When you delete it, your profile, transactions, goals and password hash are erased from our data store, and finVerse clears its data from the browser you are using. If you were signed in on another device, sign out there too to clear its local copy.</p>
  </> },
  { id: "rights", title: "Your rights", body: <>
    <p>Under the DPDP Act you have the right to:</p>
    <Bullets items={[
      <><B>Access and export</B> your data: Settings &rarr; Your data &rarr; Export my data downloads everything we hold as a JSON file.</>,
      <><B>Correct and update</B> it: edit your profile in Settings, and edit or delete any transaction or goal in the app.</>,
      <><B>Erase</B> it: Settings &rarr; Your data &rarr; Delete account permanently deletes your account.</>,
      <><B>Withdraw consent</B>, by deleting your account as above.</>,
      <><B>Grievance redressal</B>: contact us first (below). If you are not satisfied, you may complain to the Data Protection Board of India.</>,
      <><B>Nominate</B> another person to exercise these rights on your behalf in the event of death or incapacity, by contacting us.</>,
    ]} />
  </> },
  { id: "security", title: "How we protect it", body: <>
    <Bullets items={["Passwords are hashed with scrypt; sessions use signed tokens that expire after 30 days.", "Sign-in attempts are rate-limited and accounts are temporarily locked after repeated failures.", "All traffic is encrypted in transit over HTTPS.", "Deleting your account requires your password."]} />
    <p>No system is perfectly secure. If a personal data breach affects you, we will tell you and the Data Protection Board as the DPDP Act requires.</p>
  </> },
  { id: "children", title: "Children", body: <p>finVerse is meant for adults. If you are under 18, please use finVerse only with the verifiable consent of a parent or guardian.</p> },
  { id: "changes", title: "Changes to this policy", body: <p>If we change how we handle your data, we will update this page and the &ldquo;Last updated&rdquo; date. For significant changes we will ask for your consent again inside the app.</p> },
  { id: "contact", title: "Contact and grievances", body: <>
    <p>For questions, data requests or complaints, contact the finVerse team: Vedantam Revanth Sai and Dasari Navya Sri, KL University (project Y23-HTE-PROJECT-107).</p>
    <p>See also our <Link href="/terms" className="link">Terms of Use</Link>.</p>
  </> },
];

export default function PrivacyPage() {
  return <LegalLayout eyebrow="Privacy Policy" title={<>Your data, <span className="lv-grad-text">in plain English</span>.</>} other={{ href: "/terms", label: "Terms of Use" }}
    intro={<p>This policy explains what finVerse stores about you, why, where it lives, how long we keep it, and how you can see, change or delete it. It is written for India&apos;s Digital Personal Data Protection Act, 2023.</p>} sections={sections} />;
}
