/**
 * Agent Launch: the fixed-price USD offer for US and UK teams.
 * Published in English only (like Insights); other locales show a short note and defer to the
 * English URL. Every claim here traces to firm/COMPANY.md, firm/playbooks/pricing.md (Part 6),
 * firm/templates/sow.md and client/src/data/work.ts. Change prices in both places together.
 */

export const AGENT_LAUNCH_PATH = "/agent-launch";
export const AGENT_LAUNCH_PRICES = { core: 5000, plus: 8000, diagnostic: 1200 } as const;

export type ProofCard = {
  slug: string;
  name: string;
  kind: "client" | "demo";
  text: string;
  tryThis: string;
  url: string;
  image: string;
};

export const agentLaunch = {
  metaTitle: "AI Agent Launch: One Workflow, Fixed Price | CubicTech",
  metaDescription: "A fixed-price AI agent for US and UK small businesses: one workflow, built on your tools, live 4–6 weeks from kickoff. From USD 5,000.",
  englishNote: "This page is for US and UK teams and is published in English. Prices are in USD.",

  hero: {
    eyebrow: "Agent Launch · fixed price in USD",
    title: "One AI agent that takes one repetitive job off your team.",
    subtitle:
      "We build an AI agent for one workflow: answering enquiries, booking appointments, triaging a shared inbox or following up leads. It runs on your own accounts, and a person approves anything that matters. USD 5,000 or 8,000, fixed in writing, live 4–6 weeks from kickoff.",
    primaryCta: "Book a 30-minute call",
    secondaryCta: "See the two tiers",
    asyncCta: "Prefer writing? Describe the job",
  },

  problem: {
    eyebrow: "Why this exists",
    title: "The demo is easy. Making it reliable is the work.",
    text: "Your team answers the same questions, re-types the same data and chases the same leads every day. A chatbot or a Zapier flow gets you a demo. The hard part is making it right every time, connected to your tools, with someone accountable for it.",
    points: ["Tested against your own examples before launch", "A person approves anything that sends, pays or promises", "Your accounts, your code, your data"],
  },

  tiers: {
    eyebrow: "Pricing",
    title: "Two tiers. One workflow. Fixed price.",
    subtitle: "Prices are in USD and are fixed in your proposal before you sign.",
    core: {
      name: "Core",
      price: "USD 5,000",
      weeks: "4 weeks from kickoff",
      for: "One job, one channel, up to two tools.",
      items: [
        "One workflow, one agent",
        "One channel: website chat, shared inbox or form",
        "Up to 2 integrations with a self-serve API",
        "Your FAQ and documents as its knowledge",
        "Approval inbox and a full action log",
        "Tested on 50 of your real examples",
        "Clickable prototype within 48 hours of kickoff",
        "Code, runbook, diagram, walkthrough video",
        "2 review rounds · 30-day defect warranty",
      ],
    },
    plus: {
      name: "Plus",
      price: "USD 8,000",
      weeks: "6 weeks from kickoff",
      for: "One job with linked steps, two channels, up to three tools.",
      items: [
        "One workflow with up to 3 linked steps",
        "Two channels",
        "Up to 3 integrations with a self-serve API",
        "Owner dashboard: approvals, activity, hand-offs",
        "Tested on 100 examples, with a re-runnable test script",
        "Clickable prototype within 48 hours of kickoff",
        "Code, runbook, diagram, walkthrough video",
        "3 review rounds · 30-day defect warranty",
      ],
    },
    popular: "Most teams start here",
    paymentNote: "40% to start, 30% at the midpoint, 30% at launch.",
    excludedTitle: "Not included",
    excluded: [
      "A second workflow",
      "Model training or fine-tuning",
      "SMS, WhatsApp, voice or phone agents; mobile apps",
      "Data clean-up or migration beyond the agreed source",
      "Tools without a self-serve API",
      "Patient health information, card data or regulated advice",
      "Legal or compliance sign-off",
      "Consent to contact your customers, which stays with you",
      "AI usage, hosting and licences, which are listed in your proposal and billed at cost",
    ],
    diagnostic:
      "Not sure which job to start with? The one-week Diagnostic (USD 1,200) gives you a written plan with costed options. The full fee is credited if the build starts within 30 days.",
    custom: "More than one workflow? That's a custom AI build, from USD 10,000.",
    customCta: "See AI solutions",
  },

  how: {
    eyebrow: "Process",
    title: "How it works",
    beforeLabel: "Before we start",
    before: ["Free 30-minute call", "Proposal with one fixed price, valid 14 days", "Sign the SOW and pay 40%"],
    coreTitle: "Core: 4 weeks",
    core: [
      { week: "Week 1", text: "Kickoff and access. Clickable prototype within 48 hours. Your examples collected, tools connected in staging." },
      { week: "Week 2", text: "The agent runs end to end in staging. Review 1, then the 30% midpoint payment." },
      { week: "Week 3", text: "Approval rules, failure handling and test results against the agreed pass rate. Review 2." },
      { week: "Week 4", text: "Launch on your accounts once it passes. Runbook, walkthrough, handover. Final 30%; the 30-day warranty starts." },
    ],
    plusTitle: "Plus: 6 weeks",
    plus: [
      { week: "Weeks 1–2", text: "Kickoff, 48-hour prototype, examples collected, first channel and tools connected in staging." },
      { week: "Week 3", text: "All linked steps run end to end. Review 1, then the 30% midpoint payment." },
      { week: "Weeks 4–5", text: "Second channel, owner dashboard, approval rules, test results. Reviews 2 and 3." },
      { week: "Week 6", text: "Launch once it passes. Test script, runbook, walkthrough, handover. Final 30%; warranty starts." },
    ],
    delayNote: "Dates assume access, examples and approvals arrive on time. Delays on either side move the dates by the same amount.",
  },

  proof: {
    eyebrow: "Proof",
    title: "What we've built that's closest to this",
    subtitle: "Client projects are live in production. The demo runs on sample data so you can try it safely.",
    clientLabel: "Client project · live",
    demoLabel: "Demo · sample data",
    tryThis: "Try this",
    open: "Open it",
    cards: [
      {
        slug: "humorah",
        name: "Humorah: AI room redesign",
        kind: "client",
        text: "A vision model reads the customer's room, a rulebook picks real products within budget, then the room is redesigned. Accounts, payments with automatic refunds, and an admin dashboard.",
        tryThis: "Upload a photo of a bedroom, choose a style and a budget, and compare the redesign with the product list.",
        url: "https://bedroom-ai.vercel.app",
        image: "/images/work/humorah.webp",
      },
      {
        slug: "superfox-roam",
        name: "Superfox Roam",
        kind: "client",
        text: "A travel platform with an AI trip planner that drafts a day-by-day itinerary, plus bookings, payments, a sales workspace and an admin console with roles.",
        tryThis: "Open the AI Planner from the top menu and ask for a 5-day Kerala trip.",
        url: "https://www.superfoxroam.com",
        image: "/images/work/superfox-roam.webp",
      },
      {
        slug: "aria-frontdesk",
        name: "Aria: AI front desk",
        kind: "demo",
        text: "The closest demo of a Core build: a chat agent that books and reschedules appointments, offers cancelled slots to a waitlist, and reports to an owner dashboard.",
        tryThis: "Chat with Aria as a patient and book a treatment, then open the Owner Dashboard.",
        url: "https://aria-frontdesk.vercel.app/",
        image: "/images/work/aria-frontdesk.webp",
      },
    ] satisfies ProofCard[],
    chatNote: "The \"Ask us anything\" chat on this site is an assistant we built and run ourselves. Try it.",
    closing: "On the call we'll show you the build closest to your workflow, live.",
  },

  builder: {
    eyebrow: "Who builds it",
    name: "Chaitanya Khurana",
    role: "Founder & principal engineer",
    text: "Chaitanya scopes, designs and builds every CubicTech project, from websites to AI agents and full web applications. You talk to the person writing the code, from the first call to handover.",
    location: "Based in India (IST, UTC+5:30)",
    more: "More about us",
  },

  terms: {
    eyebrow: "Terms",
    title: "Terms in plain English",
    items: [
      { title: "Fixed price", text: "One price in your proposal. Any change is quoted in writing and starts only after you approve it." },
      { title: "Pay by milestone", text: "40% to start, 30% at the midpoint, 30% at launch. Invoices are due within 7 days." },
      { title: "You own the code", text: "Once paid in full, the deliverables and source code made for you are yours. Open-source parts keep their own licences." },
      { title: "Your accounts", text: "Hosting, domain and data sit on accounts in your name, or we set them up and transfer them to you." },
      { title: "30-day warranty", text: "Code bugs, or the agent falling below the agreed pass rate, are fixed free for 30 days." },
      { title: "NDA on request", text: "Send your NDA and we'll sign it before you share details." },
      { title: "14-day exit", text: "Either side can end the contract with 14 days' written notice. You get everything built so far, in a usable state." },
      { title: "No hidden costs", text: "AI usage, hosting and licences are estimated and listed in your proposal." },
    ],
  },

  faqEyebrow: "FAQ",
  faqTitle: "Questions US and UK teams ask first",
  faq: [
    { q: "How do calls work across time zones?", a: "We're in India (UTC+5:30). The booking page shows open slots in your own time zone. Written weekly updates and a staging link mean nothing depends on being online at the same time. You can also describe the job in writing and get a reply within one working day." },
    { q: "What do we sign?", a: "A written proposal with one fixed price, valid 14 days, then a statement of work listing scope, exclusions, milestones and the test pass rate. We sign your NDA first if you want one." },
    { q: "Who owns the code?", a: "You do, once paid in full: every deliverable and the source code made for your project. Open-source components stay under their own licences. We keep our existing tools and license them to you as part of the deliverables." },
    { q: "How do we pay?", a: "40% to start, 30% at the midpoint, 30% at launch, invoiced in USD and due within 7 days. You review each milestone before paying for the next." },
    { q: "How do you handle our data?", a: "The agent uses only the data the workflow needs, on cloud accounts in your name. We use AI providers whose business terms don't train on your data, and we document where your data goes. If the agent will handle personal data of UK or EU residents, the data-protection terms are agreed in writing before work starts." },
    { q: "How will we know what's happening?", a: "A private project portal shows milestones, written weekly updates, quotes and invoices. A staging link lets you try the agent while it's built. We reply within one working day." },
    { q: "What if the agent gets things wrong?", a: "We scope it to tasks it can do reliably, test it on your real examples against an agreed pass rate, limit what it's allowed to do, and require a person's approval to send, pay or promise anything. Every action is logged." },
    { q: "What if the project goes wrong?", a: "The price is fixed and you pay by milestone. Changes are quoted in writing before they start. If either side ends the contract, you get everything built so far in a usable state." },
    { q: "You're one person. What's the risk?", a: "The founder scopes, designs and builds every project and is your contact throughout. We run one Agent Launch build at a time, so your start date is real. The code, runbook and accounts are yours, so any developer can take over." },
    { q: "What will it cost to run each month?", a: "AI usage, hosting and licences are paid by you directly or billed at cost. We estimate them during scoping, list them in your proposal and set usage alerts." },
  ],

  cta: {
    title: "Tell us the one job you'd hand to an agent.",
    text: "On a 30-minute call we'll show you the closest build and tell you honestly whether it fits USD 5,000, 8,000 or neither.",
    primary: "Book a 30-minute call",
    formTitle: "Or describe the job in writing",
    formHint: "Which job would the agent take over? Which tools does it touch? Roughly how many a week?",
  },
};
