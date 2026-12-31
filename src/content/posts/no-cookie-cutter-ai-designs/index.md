---
title: "Say NO to cookie-cutter AI designs"
description: "I asked Antigravity to build the same settings page twice. See what changed when I gave it a DESIGN.md file with typography, colour and layout rules."
pubDate: 2026-05-09
topics: ["AI", "Web"]
tags: ["Design", "AI"]
cover: "./image-01.png"
coverAlt: "Say NO to cookie-cutter AI designs"
mediumUrl: "https://nikhiladigaz.medium.com/say-no-to-cookie-cutter-ai-designs-b7782889db23"
---

By no means am I a world-class designer. I mostly love working with backend, but I enjoy working on frontend now and then. Exploring new frameworks and libraries is where most of my weekends are usually spent.

But even I can tell when an LLM was used to design a website. The same old Tailwind gradients, the boxy cards, and rounded corners, etc. No doubt it’s functional, but it’s very boring and invisible. It has **no brand**, **no personality**, and **no specific UX opinion**.

> In the age of AI-assisted development, “good enough” is becoming the new technical debt.

> [View on x.com](https://x.com/adamwathan/status/1953510802159219096?ref_src=twsrc%5Etfw%7Ctwcamp%5Etweetembed%7Ctwterm%5E1953510802159219096%7Ctwgr%5Ee22f31c56e22ebf81a9c5e9c3f4c381f8b67091f%7Ctwcon%5Es1_c10&ref_url=https%3A%2F%2Fpublish.twitter.com%2F%3Furl%3Dhttps%3A%2F%2Ftwitter.com%2Fadamwathan%2Fstatus%2F1953510802159219096)

Believe me, I was the happiest guy when I realised I didn't need to spend hours fighting with **pixels** & **rem** values in CSS to center a div, but it’s not worth it if my web app looks like a carbon copy of every other weekend project on GitHub.

This problem can be addressed by providing a very detailed prompt that explains everything, but even then, as your conversation grows longer, some of your rules will be ignored due to context limits.

## Enter DESIGN.md - The “System Prompt” for your UI

This is where the [awesome-design-md](https://github.com/voltagent/awesome-design-md) specification changes the game. Instead of repeating yourself in every prompt, hoping the LLM remembers your preference for “brutalist borders” five messages deep, you create a dedicated source of truth.

The **DESIGN.md** specification was introduced by [Google Stitch](https://stitch.withgoogle.com/), Google’s AI-powered design-to-code tool. Stitch uses a structured design file to anchor its outputs to a consistent visual identity, ensuring that as a project grows, the AI never loses the thread of the intended aesthetic.

The awesome-design-md project on GitHub has since taken this idea further, building a community-maintained library of ready-made DESIGN.md files for popular brand systems and design languages that any project can adopt.

By keeping a structured file in your root directory, you’re providing a constant reference point for:

-   **Design Tokens:** your specific color palette, spacing scales, and typography
-   **Component personas:** How a button should feel, not just what color it is
-   **Layout logic:** Should it be a dense “dashboard” view or an “airy” landing page?

## Let’s put this to the test 🕵🏻‍♂️

I decided to test this using Antigravity IDE, which is built to be deeply context-aware. I wanted to see the before and after of a simple request. **“Build a comprehensive user settings page.”**

### **The “Before” (No DESIGN.md)**

![Before DESIGN.md, the profile page uses a blue sidebar selection and separate cards for the avatar and form.](./image-02.png)
_Before DESIGN.md_

Overall, this is a very functional but very boring design with no proper “flow.”

### The “After” (With DESIGN.md)

I decided to use the BMW’s DESIGN.md file. Just run this command in your project’s root folder, and it’ll add the file.

```bash
npx getdesign@latest add bmw
```

Once done, I used the same prompt but specified that it strictly follow the guidelines in the DESIGN.md file. Here’s how the output looked.

![After DESIGN.md, the profile page uses a single column, subtle dividers and a blue Save button at the bottom.](./image-03.png)
_After DESIGN.md 🚀_

-   **Immediate brand identity**
-   **Intentional Typography**
-   **Visual sophistication**
-   **Cohesion over Chaos**

Apart from these, I was also surprised to see that the AI was able to pick up subtle animations when switching between different sections in the sidebar.

### Making it a global/workspace rule in Antigravity

One of the real power moves is adding your DESIGN.md as a global/workspace rule for your project in Antigravity IDE. Rather than referencing the file in every individual prompt, you configure it once at the project level. Every subsequent AI request inherits your design constraints automatically, even across multiple sessions, even as the context window rolls over.

This transforms DESIGN.md from a reference document into actual IDE infrastructure. The design system becomes part of the tool, not just a file in your repo.

![An Always On editor rule tells the agent to read DESIGN.md before working on UI tasks.](./image-04.png)
_Antigravity workspace rule to use DESIGN.md_

> One practical note: Antigravity’s workspace rules have a **12,000 character limit**, so don’t try to paste your entire DESIGN.md in, just point to it. One line telling the agent to read and follow the file before any UI work is enough.

### Write your own DESIGN.md

You don’t have to use BMW’s (or anyone else’s) design system. The real value of DESIGN.md is that it’s a format, and you can fill it with _your own_ brand’s personality.

Start with the fundamentals: pick your color palette and write it down as named tokens (--color-primary, --color-surface, etc.). Describe your typography choices. Write one paragraph about how a primary button should feel, not just its hex code, but its weight, its shadow philosophy, its hover behavior. That's it. That's enough to get started.

```
# DESIGN.md — example starter

## Design Tokens
--color-primary: #1a1714
--color-accent: #c94a1e
--font-display: 'Playfair Display', serif
--font-body: 'DM Sans', sans-serif

## Component Philosophy
Buttons are flat with 2px borders. No rounded corners.
Hover state shifts background to primary color.
No drop shadows anywhere in the UI.

## Layout Logic
Editorial spacing: generous whitespace, 680px max content width.
Section breaks use a thin rule, never a card container.
```

You don’t need to write a 300-line spec on day one. A one-page DESIGN.md that captures your honest aesthetic opinions is worth more than a comprehensive one that you’ll never update.

## DESIGN.md is not a silver bullet, and that’s fine

Let’s be clear about what DESIGN.md is and isn’t. It’s a constraint document, not a magic wand. The AI still has to interpret it, and interpretation is still imperfect. A vague DESIGN.md produces vague results. A contradictory one confuses the model.

But what it _does_ reliably solve is the context problem. Your aesthetic preferences no longer evaporate five messages into a conversation. The LLM has a durable anchor, something to return to when it’s about to reach for the default purple gradient one more time.

> The best DESIGN.md isn’t comprehensive. It’s honest. It captures your actual opinions, not aspirational design-system ideals that nobody enforces.

## The Takeaway

AI is compressing the time between idea and working software. But it’s also compressing the _differentiation_ between projects. The engineers who build memorable products in the next few years won’t be the ones who prompt the best. They’ll be the ones who’ve thought carefully about what their software should feel like and found ways to encode that into their workflow.

DESIGN.md is one small, practical way to do exactly that.
