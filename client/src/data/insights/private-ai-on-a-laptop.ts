import type { Article } from "./types";

export const privateAiOnALaptop: Article = {
  slug: "private-ai-legal-review-on-a-laptop",
  title: "Legal AI that never leaves the laptop: how we run a small model on a 4 GB graphics card",
  description: "How Briefcase reviews contracts with a local AI model: clause splitting, quote checking, rule-based Indian-law checks and encryption, all on one laptop.",
  excerpt: "Lawyers cannot paste client files into a cloud chatbot. How we built document review that runs offline on an ordinary laptop, and the checks that keep a small model honest.",
  topic: "AI",
  published: "2026-12-06",
  service: "ai-solutions",
  cover: { src: "/images/work/briefcase.webp", alt: "Briefcase, a desktop app for private legal document review, showing a contract with findings linked to highlighted clauses." },
  takeaways: [
    "For confidential work, the model can run on the user's own computer. Briefcase sends 0 bytes of document text online.",
    "A small local model makes specific, repeatable mistakes. Plain code catches them: every quote is checked against the source, and dates and statutes are never left to the AI.",
    "Privacy is a design decision, not a setting. It shapes the model, the storage, the network and even where temporary files go.",
  ],
  sections: [
    {
      heading: "The document a lawyer cannot paste into a chatbot",
      blocks: [
        { type: "p", text: "A lawyer receives a 60-page shareholders' agreement on Friday evening. The client wants a risk summary by Monday. Cloud AI tools would read it in a minute, but the agreement is confidential, the client never agreed to share it with a third-party service, and professional duties do not pause for convenience. So the lawyer reads it by hand, clause by clause, all weekend." },
        { type: "p", text: "That was the problem behind **Briefcase**, a Windows desktop app we built for Indian lawyers. It reviews contracts, pleadings, notices and judgments with an AI model that runs **on the lawyer's own laptop**. Nothing is uploaded. There is no account in the cloud, no server we operate, and no copy of the document anywhere except the lawyer's own disk." },
        { type: "quote", text: "The safest way to protect a document from the internet is to never send it there." },
        { type: "p", text: "This article explains how that works, for both the partner deciding whether to trust it and the engineer wondering how it is built. The same design applies well beyond law: to medical records, financial statements, HR files and any document a business cannot hand to a third party." },
      ],
    },
    {
      heading: "Cloud AI or local AI: what actually changes",
      blocks: [
        { type: "p", text: "When you use a typical AI chatbot, your text travels over the internet to the provider's servers, a very large model reads it there, and the answer travels back. The provider's terms decide what happens to your text afterwards." },
        { type: "p", text: "With local AI, the model is a file on your own computer, and a program called a runtime loads it onto your graphics card and runs it there. Briefcase uses **Ollama** as the runtime and Google's open **Gemma 3** model in its 4-billion-parameter size (gemma3:4b). The trade-off is simple:" },
        {
          type: "list",
          items: [
            "**What you gain:** the text never leaves the machine, it works without internet, and there is no per-page usage bill.",
            "**What you give up:** a model small enough to run on a laptop is less capable than the largest cloud models, and it is slower.",
          ],
        },
        { type: "p", text: "We built and tuned Briefcase on a laptop with a GTX 1650, a graphics card with just 4 GB of memory. If it works well there, it works on the machines lawyers already own. The whole design follows from accepting the small model's limits and building around them, rather than pretending they are not there." },
        { type: "figure", src: "/images/insights/briefcase-architecture.svg", alt: "Architecture diagram: inside a dashed laptop boundary, a document moves through OCR, clause splitting, the local model, a quote checker, 16 rule checks, encrypted storage and back into Word. The internet box shows 0 bytes of document text.", caption: "The full path of a document in Briefcase. Every step happens inside the laptop." },
      ],
    },
    {
      heading: "Step by step: how a 60-page contract gets reviewed",
      blocks: [
        { type: "h3", text: "1. Reading the file without leaving traces" },
        { type: "p", text: "Scanned PDFs need OCR, which turns page images into text. Briefcase uses Tesseract, a well-established open-source OCR engine. Most tools write each page image to a temporary folder first. Briefcase passes pages through memory pipes instead, so **no page images land in temp folders** where backup tools, sync clients or other software might pick them up." },
        { type: "h3", text: "2. Splitting at clause boundaries" },
        { type: "p", text: "A small model can only pay attention to a limited amount of text at once. So the document is split into parts of about 7,000 characters. The important detail is where the cut falls: **at clause boundaries**, not in the middle of a sentence. A clause split in half is a clause misread." },
        { type: "p", text: "Each part is reviewed in the background, and progress is saved as it goes. Close the tab or restart the computer and the review resumes from the next part. A single PDF can run to 5,000 pages." },
        { type: "h3", text: "3. Reading each part, with a self-check" },
        { type: "p", text: "The model reads each part, explains the risks, and must back every point with a quote from the text. That takes about two to three minutes per 7,000-character part, including a self-check. A question about a document that is already loaded takes around 20 seconds. It is slower than the cloud, and it runs while the lawyer does something else." },
        { type: "h3", text: "4. Writing back into the client's own Word file" },
        { type: "p", text: "For Word uploads, suggested redrafts and comments are written into the client's original file as tracked changes. Numbering, styles and tables stay untouched, so the lawyer reviews in Word, as they always have, rather than copying text out of a chat window." },
      ],
    },
    {
      heading: "Small models make specific mistakes. Code catches them.",
      blocks: [
        { type: "p", text: "This is the most important part of the design. A small model is useful at reading and explaining, but it makes **specific, repeatable mistakes**: it paraphrases a clause and presents it as a quote, it gets a clause number wrong, it miscounts days. In legal work, each of these is dangerous. So for every mistake we saw in real runs, we added a deterministic check: ordinary code that gives the same answer every time." },
        { type: "h3", text: "Every quote is checked against the source" },
        { type: "figure", src: "/images/insights/briefcase-quote-check.svg", alt: "Diagram: the model's finding includes a quote; code matches it against the document and labels it verified, close match or not found.", caption: "An illustrative finding. Each quote the model uses is matched against the document and labelled before the lawyer sees it." },
        { type: "p", text: "When the model cites a clause, Briefcase searches the document for that exact text and labels the quote **verified**, **close match** or **not found**. A second pass then asks the model whether each quote really supports the point it is making. Clause and page numbers always come from the document itself, never from the model. In briefs, names, dates and amounts are matched to the source and marked with a warning if they are not there." },
        { type: "h3", text: "The law that should never be guessed" },
        { type: "p", text: "Some legal questions have exactly one right answer. There, AI adds risk and no value, so Briefcase uses plain code:" },
        {
          type: "list",
          items: [
            "**Limitation dates.** The last day is computed with the first day excluded under s.12(1) of the Limitation Act, time for a certified copy added under s.12(2), and a Sunday or court holiday rolled to the next working day under s.4. It also covers the NI Act s.142, Consumer Protection Act s.69 and Arbitration Act s.34(3).",
            "**Cheque bounce notices.** Drafts under s.138 of the Negotiable Instruments Act are checked for the 15 days from receipt, and the draft is flagged if they are not respected.",
            "**The new criminal codes.** For documents dated after 1 July 2024, references to the IPC, CrPC and Evidence Act are mapped to the BNS, BNSS and BSA, with citation format and year checks.",
            "**Contract rules.** Sixteen Indian-law contract checks run with no AI involved.",
          ],
        },
        { type: "figure", src: "/images/insights/briefcase-ai-vs-rules.svg", alt: "Two columns: the local model reads, summarises, drafts and answers questions; plain code handles limitation dates, the s.138 notice period, criminal-code mapping, section numbers and fact checks.", caption: "The division of labour. The model reads and writes; code does arithmetic and lookups." },
        { type: "quote", text: "Use AI where judgement about language helps. Use code wherever there is one right answer." },
      ],
    },
    {
      heading: "Privacy beyond “it runs locally”",
      blocks: [
        { type: "p", text: "Running the model on the laptop is the start, not the end. Data can still leak through storage, the network or a careless default. Briefcase closes each of those doors:" },
        {
          type: "list",
          items: [
            "**Encryption at rest.** Matters are stored in SQLite with optional SQLCipher encryption (AES-256, with a key derived from the user's passphrase). A stolen laptop does not mean stolen client files.",
            "**A server that talks only to its own computer.** The app's local server listens only on that machine and refuses other hosts and cross-site requests, so a web page open in the browser cannot quietly query it.",
            "**Online extras off by default.** Citation lookup and the download of a speech model are the only online features. Both are off until switched on, and neither ever sends document text.",
            "**No lock-in.** The licence is checked offline. Without one, every feature still works and the data is never locked.",
          ],
        },
        { type: "p", text: "For firms, a team mode adds sign-in for partners and associates, an audit trail of who changed what, and partner review before anything goes out." },
      ],
    },
    {
      heading: "What it does not do",
      blocks: [
        { type: "p", text: "Honest limits are part of the product. Briefcase is **not legal advice**, and every output is marked for the lawyer to verify. A 4-billion-parameter model will still misread an unusual clause sometimes; the checks are there to make those errors visible, not to promise there are none. It is slower than a cloud service. And it is a private product, not open source, with no public web demo on purpose, because a web demo would contradict the point." },
        { type: "p", text: "Before every build, 199 automated tests run. They do not prove the model is always right. They prove that the parts that must never be wrong (dates, numbers, quotes and statute mapping) behave the same way every time." },
      ],
    },
    {
      heading: "Does your business need private AI?",
      blocks: [
        { type: "p", text: "Local AI is worth the extra engineering when at least one of these is true:" },
        {
          type: "list",
          items: [
            "Your documents are confidential by law, contract or professional duty: legal, medical, financial or HR files.",
            "Your clients would ask, “where does my data go?”, and “to a US server” is not an answer they would accept.",
            "You process enough pages that a per-page cloud bill would add up quickly.",
            "Your team works somewhere the internet is unreliable.",
          ],
        },
        { type: "p", text: "If none of these apply, a cloud model under proper business terms is usually faster and cheaper, and we will tell you so. You can read more about our approach on the [AI solutions](/services/ai-solutions) page, see Briefcase alongside our other builds on [our work page](/work), or [book a free 30-minute call](/book) to talk through your documents." },
        { type: "prices", offers: ["diagnostic", "ai"] },
      ],
    },
  ],
  faqs: [
    { q: "Is a small local model good enough for legal work?", a: "For reading, summarising and spotting risks, with a lawyer checking the output, yes. It is not good enough on its own, which is why quotes, numbers, dates and statute references are checked by code rather than trusted." },
    { q: "What computer does it need?", a: "Briefcase was built and tuned on a laptop with a 4 GB GTX 1650 graphics card. A faster graphics card makes it faster; the design does not need a server." },
    { q: "Does anything go to the internet?", a: "No document text, ever. The only online features are citation lookup and a speech-model download, and both are off until the user switches them on." },
    { q: "Can you build something like this for our documents?", a: "Yes. The same pattern (a local model, deterministic checks and encrypted storage) works for medical, financial and HR documents. Start with a Diagnostic so we can measure your documents and your hardware before quoting a fixed price." },
  ],
};
