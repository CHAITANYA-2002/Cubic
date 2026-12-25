import type { Article } from "./types";

export const aiAgentsSmallBusiness: Article = {
  slug: "ai-agents-for-small-business",
  title: "What an AI agent can (and cannot) do for a small business",
  description: "A builder's honest guide to AI agents: the jobs they do well today, where they still fail, the guardrails they need, and a safe way to start.",
  excerpt: "AI agents are good at reading, writing and sorting at any hour, and bad at being right without checks. Where they earn their keep, and where they do not.",
  topic: "AI",
  published: "2026-12-03",
  service: "ai-solutions",
  cover: { src: "/images/photos/code-screens.webp", alt: "Several screens showing code in a dark room." },
  art: "agent",
  takeaways: [
    "AI agents are good at reading, writing, sorting and drafting, at volume and at any hour.",
    "They are not reliable on their own. Anything that reaches a customer or touches money needs rules, checks and, at first, a human approval.",
    "Start with one repetitive job where a mistake is cheap to catch.",
  ],
  sections: [
    {
      heading: "Chatbot, automation, agent: the difference",
      blocks: [
        {
          type: "list",
          items: [
            "**Automation** follows fixed rules: when a form is submitted, send this email. Predictable and cheap.",
            "**A chatbot** answers questions in a conversation. A good one answers only from your own information.",
            "**An AI agent** reads a situation, decides the next step and acts with tools: checks a calendar, books the slot, drafts the reply, updates the record.",
          ],
        },
        { type: "p", text: "Most useful business systems mix all three: rules where the answer is always the same, AI where reading or writing is needed, and a person where judgement is." },
      ],
    },
    {
      heading: "Jobs AI does well today",
      blocks: [
        {
          type: "list",
          items: [
            "**Answering questions from your own material.** The assistant on this site answers only from our published pages and price list, and hands over to a person when it does not know.",
            "**Booking and rescheduling.** Our Aria demo books clinic appointments around the clock and offers cancelled slots to the waitlist.",
            "**Drafting outreach and follow-ups** for a person to approve, as in our FlowOps SDR and Larkfield Finance demos.",
            "**Reading documents**: contracts, invoices and forms. Briefcase reviews legal documents on the lawyer's own computer, with every quote checked against the source.",
            "**Sorting and routing**: classifying enquiries and replies so the right person sees them first.",
            "**Working from photos.** Humorah redesigns a customer's own room from a single photo and lists real furniture that fits the budget.",
          ],
        },
        { type: "p", text: "You can open each of these on [our work page](/work)." },
      ],
    },
    {
      heading: "Where AI still fails",
      blocks: [
        {
          type: "list",
          items: [
            "**It invents things** when the information it needs is missing, and it sounds just as confident when it is wrong.",
            "**It is not consistent.** The same question can get slightly different answers on different days.",
            "**It should not decide alone** on money, legal, medical or hiring outcomes.",
            "**Privacy needs thought.** Sending client documents to a cloud model is not acceptable for every business. Some work needs a model that runs locally.",
            "**It cannot fix an unclear process.** If nobody can write down how the job is done, an agent will not work it out either.",
          ],
        },
      ],
    },
    {
      heading: "The guardrails every agent needs",
      blocks: [
        {
          type: "list",
          items: [
            "**Approved sources only.** The agent answers from your documents and data, and says so when it cannot.",
            "**Checks before anything is sent.** Our SDR demo runs 11 deliverability and compliance checks before every email; the Larkfield Finance demo runs a 10-check compliance gate.",
            "**Human approval first.** Start with a person approving every customer-facing message. Remove the step only for message types that have proven safe.",
            "**A log of every action**, so you can see what the agent did and why.",
            "**Limits on cost and volume**, so a bug or an abusive visitor cannot run up a bill. The assistant on this site has daily caps for exactly this reason.",
          ],
        },
      ],
    },
    {
      heading: "What it costs",
      blocks: [
        { type: "p", text: "There are two costs: building the agent, and running it. Our build prices are published:" },
        { type: "prices", offers: ["ai", "diagnostic"] },
        { type: "p", text: "Running costs depend on the model and how many conversations or documents it handles. Before you sign with anyone, ask for an estimate of the monthly running cost at your expected volume, and for a hard monthly cap." },
      ],
    },
    {
      heading: "A safe way to start",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Pick one repetitive job that happens many times a week, such as answering the same five questions or drafting follow-ups.",
            "Collect real examples: 30 to 50 past enquiries and the answers a good employee gave.",
            "Build the agent with a human approving every output.",
            "Measure for a month: time saved, errors caught, customer replies.",
            "Only then widen what it is allowed to do on its own.",
          ],
        },
        { type: "p", text: "If you want a second opinion on whether AI fits your process at all, [book a free 30-minute call](/book). Sometimes the honest answer is a simple automation, not an agent." },
      ],
    },
  ],
  faqs: [
    { q: "Will an AI agent replace my staff?", a: "In a small business it usually takes over the repetitive part of a job (the same answers, the same drafts, the same data entry) so people spend their time on the work that needs judgement." },
    { q: "Is my data safe?", a: "It depends on how the agent is built. Options range from cloud models under business terms to models that run entirely on your own computer. Decide this before the build, not after." },
    { q: "Which AI model do you use?", a: "The one that fits the job. This site's assistant runs on open Llama models on Cloudflare; Interviewly uses Gemini; Briefcase runs a local model so documents never leave the computer." },
    { q: "How long does an AI project take?", a: "Usually 3–10 weeks, depending on how many systems the agent connects to and how much testing it needs. A working prototype is ready to try within 48 hours." },
  ],
};
