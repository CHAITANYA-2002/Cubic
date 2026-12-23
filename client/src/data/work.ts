// Live work shown on /work, the home page and service pages. Text lives in the i18n dictionaries
// (work.projects[slug]); this file holds what doesn't translate.
// Rule (firm/COMPANY.md): only real builds, labelled honestly. A product demo runs on sample
// data with placeholder brands; never present one as a paying client or quote its sample numbers.

export type ServiceLine = "websites" | "apps" | "ai" | "marketing";
// lab: the firm's own AI and data builds (capstones, team projects) — not client work, not a sales demo.
export type ProjectKind = "client" | "demo" | "concept" | "lab";
// live: liveUrl opens the running product. writeup: it opens the code and full technical write-up.
export type ProjectLink = "live" | "writeup";

export const SERVICE_LINES: Array<{ id: ServiceLine; service: string }> = [
  { id: "websites", service: "web-development" },
  { id: "apps", service: "web-applications" },
  { id: "ai", service: "ai-solutions" },
  { id: "marketing", service: "digital-marketing" },
];

export type Project = {
  slug: ProjectSlug;
  name: string;
  kind: ProjectKind;
  lines: ServiceLine[];
  stack: string[];
  image: string;
  liveUrl: string;
  link?: ProjectLink;
  /** The colour of its card on /work, taken from its own screens. */
  tint: string;
  /** One of our own demos that allows being shown inside this site. Its host must be in EMBED_HOSTS. */
  embed?: boolean;
  /** Has a full-page picture (<image>-tall.webp) that scrolls under the mouse. */
  tall?: boolean;
};

/** Hosts the live player may load; script/seo-files.ts puts them in the Content-Security-Policy. */
export const EMBED_HOSTS = ["https://chaitanya-2002.github.io"];

export const PROJECT_SLUGS = [
  "superfox-roam",
  "humorah",
  "mani-doro",
  "alsisar-haveli",
  "interviewly",
  "yourbrand-holidays",
  "slopewatch",
  "aml-sentinel",
  "aria-frontdesk",
  "flowops-sdr",
  "briefcase",
  "abharsh",
  "packgrid",
  "northwind-lifecycle",
  "helix-analytics",
] as const;
export type ProjectSlug = (typeof PROJECT_SLUGS)[number];

export const projects: Project[] = [
  {
    slug: "superfox-roam",
    name: "Superfox Roam",
    kind: "client",
    lines: ["websites", "apps", "ai", "marketing"],
    stack: ["React", "TypeScript", "Node API", "PostgreSQL", "Vercel"],
    image: "/images/work/superfox-roam.webp",
    liveUrl: "https://www.superfoxroam.com",
    tint: "#1a7f9c",
    tall: true,
  },
  {
    slug: "humorah",
    name: "Humorah — AI room redesign",
    kind: "client",
    lines: ["apps", "ai"],
    stack: ["React", "Vite", "FastAPI", "Supabase", "Claude vision", "gpt-image-1", "Razorpay"],
    image: "/images/work/humorah.webp",
    liveUrl: "https://bedroom-ai.vercel.app",
    tint: "#b0855c",
    tall: true,
  },
  {
    slug: "mani-doro",
    name: "Mani D'Oro — jewellery storefront",
    kind: "client",
    lines: ["websites"],
    stack: ["React", "TypeScript"],
    image: "/images/work/mani-doro.webp",
    liveUrl: "https://manidoroofficial.com",
    tint: "#c08a3c",
    tall: true,
  },
  {
    slug: "abharsh",
    name: "ABHARSH — lab website and software",
    kind: "client",
    lines: ["websites", "apps"],
    stack: ["Django", "Python", "Role-based portals"],
    image: "/images/work/abharsh.webp",
    liveUrl: "https://www.abharsh.com",
    tint: "#4fb3c9",
    tall: true,
  },
  {
    slug: "packgrid",
    name: "Packgrid",
    kind: "demo",
    lines: ["websites"],
    stack: ["React", "Vercel"],
    image: "/images/work/packgrid.webp",
    liveUrl: "https://packgrid-demo.vercel.app/",
    tint: "#8fbf57",
  },
  {
    slug: "alsisar-haveli",
    name: "Alsisar Haveli — heritage hotel system",
    kind: "concept",
    lines: ["websites", "apps"],
    stack: ["Next.js 15", "TypeScript", "Tailwind", "Neon Postgres", "Vercel"],
    image: "/images/work/alsisar-haveli.webp",
    liveUrl: "https://alsisar-haveli-demo.vercel.app",
    tint: "#a06a45",
    tall: true,
  },
  {
    slug: "interviewly",
    name: "Interviewly — AI interviewer",
    kind: "lab",
    lines: ["apps", "ai"],
    stack: ["Next.js 16", "TypeScript", "Gemini", "Whisper", "FastAPI", "Render"],
    image: "/images/work/interviewly.webp",
    liveUrl: "https://interviewly-ow35.onrender.com",
    tint: "#7a5cf0",
  },
  {
    slug: "yourbrand-holidays",
    name: "YourBrand Holidays — travel platform",
    kind: "demo",
    lines: ["websites", "apps", "ai"],
    stack: ["React", "TypeScript", "Node API", "PostgreSQL", "Gemini", "Razorpay"],
    image: "/images/work/yourbrand-holidays.webp",
    liveUrl: "https://yourbrand-holidays.vercel.app",
    tint: "#1f8a74",
    tall: true,
  },
  {
    slug: "slopewatch",
    name: "Slopewatch — landslide early warning",
    kind: "lab",
    lines: ["ai", "apps"],
    stack: ["Python", "MySQL", "XGBoost", "SHAP", "Streamlit"],
    image: "/images/work/slopewatch.webp",
    liveUrl: "https://github.com/CHAITANYA-2002/imarticus/tree/main/imarticus%20projects/Capstone%201",
    tint: "#b07a45",
    link: "writeup",
  },
  {
    slug: "aml-sentinel",
    name: "AML Sentinel — money-laundering triage",
    kind: "lab",
    lines: ["ai"],
    stack: ["SQL", "SQLite", "Python", "scikit-learn", "networkx", "Power BI"],
    image: "/images/work/aml-sentinel.webp",
    liveUrl: "https://github.com/CHAITANYA-2002/imarticus/tree/main/imarticus%20projects/capstone%20-powerbi/blog",
    tint: "#3f74a3",
    link: "writeup",
  },
  {
    slug: "aria-frontdesk",
    name: "Aria — AI front desk",
    kind: "demo",
    lines: ["ai", "marketing"],
    stack: ["Next.js", "TypeScript", "Agent engine"],
    image: "/images/work/aria-frontdesk.webp",
    liveUrl: "https://aria-frontdesk.vercel.app/",
    tint: "#c7a463",
    tall: true,
  },
  {
    slug: "flowops-sdr",
    name: "FlowOps — AI sales outreach agent",
    kind: "demo",
    lines: ["ai", "marketing"],
    stack: ["JavaScript", "Rules engine", "Simulation"],
    image: "/images/work/flowops-sdr-v3.webp",
    liveUrl: "https://chaitanya-2002.github.io/client-work/sdr-email-agent-demo/sdr-client-demo.html",
    tint: "#4a63d8",
    tall: true,
    embed: true,
  },
  {
    slug: "briefcase",
    name: "Briefcase — private AI legal review",
    kind: "demo",
    lines: ["ai", "apps"],
    stack: ["Python", "FastAPI", "Ollama", "SQLCipher"],
    image: "/images/work/briefcase.webp",
    liveUrl: "https://chaitanyakhurana.com/briefcase/",
    tint: "#2f6aa3",
    tall: true,
    link: "writeup",
  },
  {
    slug: "northwind-lifecycle",
    name: "Northwind — lifecycle email agent",
    kind: "demo",
    lines: ["ai", "marketing"],
    stack: ["HTML", "JavaScript", "Data validation"],
    image: "/images/work/northwind-lifecycle.webp",
    liveUrl: "https://chaitanya-2002.github.io/client-work/finance-email-agent-demo/client-demo.html",
    tint: "#1f87a8",
    tall: true,
    embed: true,
  },
  {
    slug: "helix-analytics",
    name: "Helix — revenue dashboard",
    kind: "demo",
    lines: ["apps"],
    stack: ["React", "Vite", "Tailwind"],
    image: "/images/work/helix-analytics.webp",
    liveUrl: "https://chaitanya-2002.github.io/client-work/helix/",
    tint: "#7a52d6",
    tall: true,
    embed: true,
  },
];

export const projectsFor = (line: ServiceLine) => projects.filter((project) => project.lines.includes(line));
export const projectBySlug = (slug: string) => projects.find((project) => project.slug === slug);
