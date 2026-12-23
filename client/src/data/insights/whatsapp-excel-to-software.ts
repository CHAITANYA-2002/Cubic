import type { Article } from "./types";

export const whatsappExcelToSoftware: Article = {
  slug: "whatsapp-excel-to-custom-software",
  title: "WhatsApp and Excel are running your business. 7 signs it is time for your own software",
  description: "When spreadsheets and chat groups stop scaling: seven warning signs, what a custom web app replaces, when off-the-shelf tools are enough, and how to start small.",
  excerpt: "Spreadsheets and chat groups are a great way to start a business and a hard way to grow one. Seven signs you have outgrown them, and a low-risk way to move.",
  topic: "Operations",
  published: "2026-12-03",
  service: "web-applications",
  cover: { src: "/images/photos/dashboard.webp", alt: "A business dashboard with charts on a screen." },
  art: "board",
  takeaways: [
    "WhatsApp and Excel are a fine way to start. They become expensive when someone's job is copying data between them.",
    "Custom software pays back fastest on one painful workflow, not on an all-in-one system.",
    "Try off-the-shelf tools first. Build when your process is your edge, or when the tools need glue to work together.",
  ],
  sections: [
    {
      heading: "Nothing wrong with how you started",
      blocks: [
        { type: "p", text: "Almost every growing Indian business runs on the same stack: a few WhatsApp groups, a shared Excel sheet, a notebook, and one person who remembers everything. It is free, everyone already knows how to use it, and it works when the team is small." },
        { type: "p", text: "The trouble starts quietly. Orders double. A second person joins sales. The spreadsheet gets a “final_v3” copy. Nobody decided to build a system; the business just grew around one that was never designed." },
      ],
    },
    {
      heading: "Seven signs you have outgrown it",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Someone's job is copying data**: from WhatsApp to Excel, from Excel to invoices, from invoices to the accounts.",
            "**“How are we doing this month?” needs three people** and an afternoon to answer.",
            "**Things get missed when one person is on leave**: an enquiry, a booking, a follow-up.",
            "**There are several versions of the truth**: different sheets with different numbers for the same customer.",
            "**Customers chase you for updates** that you then have to chase internally.",
            "**Mistakes cost real money**: a wrong price quoted, a double booking, a lead nobody called back.",
            "**Training a new hire takes weeks**, because the process lives in someone's head.",
          ],
        },
        { type: "p", text: "If three or more of these are true, the hours you are losing are probably already costing more than software would." },
      ],
    },
    {
      heading: "What custom software actually replaces",
      blocks: [
        {
          type: "list",
          items: [
            "**An enquiry inbox** where every lead has an owner, a history and a next step with a date.",
            "**A booking or order system** that knows your availability and rules, so double bookings cannot happen.",
            "**A customer portal** where clients see status, documents and invoices without calling you.",
            "**A dashboard** that reads from one source, so the numbers agree.",
            "**Automatic messages**: confirmations, reminders and follow-ups that go out on time.",
          ],
        },
        { type: "p", text: "Two examples from [our work](/work): the Superfox Roam travel platform gives the sales team one workspace for every enquiry, and the Alsisar Haveli concept puts guests and nine hotel roles on one system. This website runs on the same kind of system: every enquiry and booked call lands in one workspace with an owner and a history." },
      ],
    },
    {
      heading: "Off-the-shelf tool or custom build?",
      blocks: [
        { type: "p", text: "Do not build what you can rent. If a ready-made CRM, booking tool or accounting package fits your process, use it. It is cheaper and faster." },
        { type: "p", text: "A custom build makes sense when:" },
        {
          type: "list",
          items: [
            "Your process is how you win, and bending it to fit a generic tool would make you worse.",
            "You would need three or four tools plus manual glue between them.",
            "Your customers need a portal or app that carries your brand, not a vendor's.",
            "Per-user subscription fees grow with every hire and now outweigh a one-time build.",
          ],
        },
      ],
    },
    {
      heading: "How to start without a big risk",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Write down one workflow end to end: who does what, in which app, and where the data lives.",
            "Pick the single step that wastes the most hours or causes the most mistakes.",
            "Build only that, as a small first version your team can use for real work.",
            "Run it for a month. Fix what people complain about.",
            "Then move the next workflow in.",
          ],
        },
        { type: "p", text: "If you are not sure where to start, the Diagnostic is a one-week paid audit that ends in a written plan with costed options. It is credited in full if you go ahead within 30 days." },
        { type: "prices", offers: ["diagnostic", "webapp"] },
      ],
    },
  ],
  faqs: [
    { q: "Will my team actually use new software?", a: "They will if it saves them time from the first week. That is why we start with the most painful step, build it with the people who do the work, and keep the first version small." },
    { q: "Can it work with WhatsApp?", a: "Yes, through the official WhatsApp Business Platform. Message templates need Meta's approval and Meta charges per conversation, so it is worth planning which messages are automatic." },
    { q: "Can my existing Excel data come across?", a: "Usually, yes. Cleaning and importing existing sheets is part of the build plan, and it is a good moment to fix duplicate and inconsistent records." },
    { q: "How long does a web application take?", a: "Usually 6–16 weeks, depending on how many workflows and roles are in the first version. You can click through a working prototype within 48 hours of the start." },
  ],
};
