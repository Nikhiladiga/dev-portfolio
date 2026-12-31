export const PROFILE = {
  name: "Nikhil Adiga",
  role: "Software Engineer",
  statement:
    "Full-stack engineer building AI-powered products, developer tools, and search systems.",
  portrait: "/nikhil.webp",
  portraitAlt: "Nikhil Adiga",
  links: {
    github: "https://github.com/Nikhiladiga",
    linkedin: "https://in.linkedin.com/in/nikhil-adiga-493bb0183",
    medium: "https://nikhiladigaz.medium.com",
    resume: "/resume.pdf",
  },
} as const;

export const NAV_ITEMS = [
  { label: "Home", href: "#home" },
  { label: "Stack", href: "#stack" },
  { label: "Experience", href: "#experience" },
  { label: "Projects", href: "#projects" },
  { label: "Pull requests", href: "#recent-pull-requests" },
  { label: "Patent", href: "#patent" },
  { label: "Writing", href: "#writing" },
] as const;

export const EXPERIENCE = [
  {
    company: "Typesense",
    role: "Developer Experience Engineer",
    dates: "Nov 2026 – Present",
    startYear: "2026",
    summary: "I work on the open-source search engine Typesense, helping developers and AI coding agents get from setup to a working search app.",
    highlights: [
      "Build the official Typesense CLI in Go for developers and coding agents such as Claude Code, Cursor, and Codex.",
      "Extend create-typesense-app to support more frameworks and let coding agents scaffold projects from the command line.",
      "Write agent skills that run repeatable migration scripts for self-hosted Typesense and Typesense Cloud.",
      "Write search guides for the official docs and Typesense Learn, including comparisons with Elasticsearch, Algolia, and PostgreSQL.",
      "Lead search optimization for the website and docs, using Ahrefs to track visibility in search results and AI answers.",
      "Maintain official code samples and speak at open-source meetups.",
    ],
    technologies: ["Go", "Typesense", "Claude Code", "Cursor", "Codex", "Ahrefs"],
  },
  {
    company: "Vinyl Equity",
    role: "Senior Software Engineer - L4",
    dates: "Jan 2025 – Nov 2026",
    startYear: "2025",
    summary: "I built the transaction import platform for 10+ issuer migrations to Vinyl Equity, including one with about 36,000 holders.",
    highlights: [
      "Imported transaction histories from legacy DAT, TXT, Excel, CSV, and PDF files into PostgreSQL.",
      "Validated S3 uploads in chunks and used AWS Lambda to process queued issuances, transfers, and cancellations in order. Streamed progress through Next.js using server-sent events.",
      "Cut holder search latency by 80% across 100,000+ records with PostgreSQL pg_trgm indexes and typo-tolerant matching.",
      "Moved all platform email from Amazon SES to SendGrid so the operations team could manage email without engineering support.",
    ],
    technologies: ["PostgreSQL", "AWS Lambda", "S3", "Next.js", "SendGrid"],
  },
  {
    company: "Sclera",
    role: "Lead Software Engineer (previously Senior Software Engineer)",
    dates: "Jan 2020 – Dec 2024",
    startYear: "2020",
    summary: "I mentored junior engineers and led a team of four to launch Sclera on iOS and Android.",
    highlights: [
      "Built a Typesense search API for a catalog of millions of products.",
      "Designed the retrieval-augmented generation (RAG) pipeline for a domain-specific chatbot with multimodal responses.",
      "Co-developed a patented peer-to-peer protocol for remote hardware access without port forwarding. Implemented it in JavaFX VPN apps for Windows, macOS, and Ubuntu.",
      "Designed the network management interface and API with React, Spring Boot, and MySQL. Integrated SSH, Telnet, and a browser terminal built with xterm.js.",
    ],
    technologies: ["Typesense", "React", "Spring Boot", "MySQL", "JavaFX"],
  },
] as const;

export const STACK = [
  { name: "React", logo: "react" },
  { name: "TypeScript", logo: "typescript" },
  { name: "Next.js", logo: "nextjs" },
  { name: "Astro", logo: "astro" },
  { name: "Node.js", logo: "nodejs" },
  { name: "Python", logo: "python" },
  { name: "Java", logo: "java" },
  { name: "Spring Boot", logo: "springboot" },
  { name: "Typesense", logo: "typesense" },
  { name: "Express", logo: "express" },
  { name: "RabbitMQ", logo: "rabbitmq" },
  { name: "PostgreSQL", logo: "postgresql" },
  { name: "MongoDB", logo: "mongodb" },
  { name: "Redis", logo: "redis" },
  { name: "Docker", logo: "docker" },
  { name: "AWS", logo: "aws" },
  { name: "Git", logo: "git" },
] as const;
