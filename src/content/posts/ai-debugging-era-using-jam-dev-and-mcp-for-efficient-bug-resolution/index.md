---
title: "AI Debugging Era: Using jam.dev and MCP for Efficient Bug Resolution"
description: "I recorded a bug in Jam and used MCP to give Windsurf the clicks, console errors and network requests behind it. Here’s how I set that up."
pubDate: 2026-03-14
topics: ["AI", "Developer Tools", "Web"]
tags: ["Debugging", "Chrome Extension", "AI", "MCP Server"]
cover: "./image-01.png"
coverAlt: "AI Debugging Era: Using jam.dev and MCP for Efficient Bug Resolution"
mediumUrl: "https://nikhiladigaz.medium.com/ai-debugging-era-using-jam-dev-and-mcp-for-efficient-bug-resolution-68dc8f2cfa55"
---

No matter how many AI tools get introduced to the software development process, debugging remains one of the most time-consuming and painful points of development 🤦🏽‍♂️

As a software engineer, nothing can be more frustrating than getting that one text from a QA at 2 pm asking for a quick call, or getting a screenshot of a 404 error boundary saying the feature isn't working.

### The Problem with Traditional Bug Reporting

We’ve all been there. A QA engineer finds a bug, takes a screenshot, writes a description, and files a ticket. You get it and immediately have questions:

\- What browser were you using?

\- What were the exact steps to reproduce?

\- Were there any console errors?

\- What network requests failed?

\- What was the application state at that moment?

The QA tries to remember, you can’t reproduce it, and the bug gets marked as “cannot reproduce” or sits in limbo for weeks 🫥

**This is the debugging tax we’ve all been paying.**

But what if I told you there’s a better way? A workflow that combines intelligent bug capture with AI-assisted debugging to transform how teams collaborate and resolve issues? 🤔

**Enter** [jam.dev](http://jam.dev) 🍓. If you don’t know what it is, in simple words, it’s

> _A browser extension that instantly captures high-fidelity bug reports — including screen recordings, console logs, network requests, and user actions — into a single shareable link for faster, developer-friendly debugging._

If your QA or Operations team runs into a bug when using the platform, they can simply record a session and pass the link to you. You’ll get access to all the browser console logs, the network request logs, and the user actions! No more getting on calls asking folks to share their screens, etc 🤕

Also, they offer a very generous free tier plan.

![Jam’s Starter plan allows 30 recordings per month of up to five minutes each. Team offers unlimited recordings of up to 15 minutes.](./image-02.png)
_Pricing for jam.dev_

Here’s an example jam.dev link that I recorded for a dummy app with intentional errors.

[https://jam.dev/c/7e3a8589-26ab-4df8-892a-a8a8fcdc9608](https://jam.dev/c/7e3a8589-26ab-4df8-892a-a8a8fcdc9608)

This is already a major upgrade over the traditional approach. But in the age of AI, the gap between _good enough_ and _great_ has never been bigger. So let’s push this further and take it to the next level 📈

Introducing [Jam MCP](https://jam.dev/docs/debug-a-jam/mcp)! 🤖

Unless you’ve been living under a rock for the past few years, you’ve probably heard of MCP (Model Context Protocol). MCP standardizes how tools interact with AI agents, allowing them to exchange structured context and produce cleaner, more reliable outputs ✨

Now imagine what this unlocks for your debugging workflow with Jam.dev. The tool already captures everything you need to understand an issue — console logs, network requests, and user actions. When this context is passed to AI tools like Claude Code, Cursor, or Windsurf (which already understand your codebase), the AI can analyze the problem, debug it, and even generate fixes with little to no developer intervention 🔥

Let me show you how easy it is to connect your jam.dev tool with Windsurf.

1.  First, add the MCP server to your Windsurf IDE. As soon as it’s added, a pop-up will appear asking you to authenticate. This will open a browser tab where you’ll be prompted to grant the required permissions from Jam.dev. Provide read/write access, approve the request, and continue with the setup.

![In Windsurf, choose MCP: Add Server, select HTTP, enter https://mcp.jam.dev/mcp and name the server Jam.](./image-03.png)
_JAM MCP server config_

2\. Once your connection is successful, you should be able to see this in your Settings -> Integrations -> AI agents section of Jam

![Jam’s Integrations tab lists two Windsurf connections under AI Agents.](./image-04.png)
_Properly configured JAM MCP_

That’s it! 🤩

Now, to test this out. Ask your IDE to fetch the contents from the jam link.

![The Jam MCP response summarizes a 22-second recording with 10 network requests and 12 user actions.](./image-05.png)
_Response from Windsurf (Claude Sonnet 4.5 model)_

Isn’t this simple?! 🥳

**Get a recording -> point your agents towards it -> ask them to fix it 🛠️**

![The agent identifies a failed network request in the Jam recording and proposes a change to App.jsx.](./image-06.png)
_Windsurf fixing all errors after multiple MCP calls to JAM_

### Conclusion

The way we build and debug software is changing rapidly. Using AI agents for development and debugging is no longer a novelty — it’s quickly becoming the baseline for modern software engineers.

The key idea here is simple: **context is king** 👑  
The more structured context you provide — logs, user actions, network traces, and code — the more powerful AI-assisted development becomes.

The engineers who embrace this shift early will move faster, debug smarter, and spend less time on repetitive investigation work.

The future of software development isn’t just writing code — it’s **orchestrating intelligent tools that understand the full context of your system**.

And we’re only getting started. 🚀
