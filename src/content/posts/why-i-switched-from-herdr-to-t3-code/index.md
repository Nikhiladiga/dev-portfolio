---
title: "Why I Switched from Herdr to T3 Code"
description: "I switched to T3 Code to use Claude Code, Codex and a local Qwen model in one window. Here’s how I run agents on my old laptop and check in from my phone."
pubDate: 2026-12-13
topics: ["Developer Tools", "AI", "Personal"]
tags: ["OpenAI", "Claude Code", "T3 Code", "AI Orchestration"]
mediumUrl: "https://nikhiladigaz.medium.com/why-i-switched-from-herdr-to-t3-code-ee25c6988aa3"
---

I moved my daily agent work from the Herdr desktop app to [T3 Code](https://github.com/pingdotgg/t3code), and I have not gone back. Herdr is a good tool. It just solves a different problem from the one I was trying to solve.

![The Herdr logo with an arrow pointing to the T3 Code logo, under the heading “Moving away from Herdr to T3 Code”.](./image-01.png)
_T3 Code is my daily driver_

I’ve been a long-time Herdr user. I used the Herdr TUI in [Ghostty](https://ghostty.org/) before the Herdr team released its desktop app. I loved how much I could customize Herdr, and the spaces and panes made me more productive.

## Where I was coming from 🧭

Before Herdr, I used the Claude Code extension in VS Code. Don’t get me wrong, I’m a hardcore terminal user, but I never liked reading agent output in one. Herdr is built around real terminal panes, so switching to it meant accepting the exact thing I disliked. Herdr was great at organizing my agents. Reading what they wrote was another matter. I made it work for a while.

At the time, I was only using Claude Code. I experimented with output formatting skills and different output styles. Then I started using OpenCode with Codex, and I was happy for some time. But when I had to work with multiple agents at the same time and wanted to do things differently, my setup started falling apart. That’s when T3 Code caught my attention.

T3 Code is a free, open-source app for desktop, web and mobile. It works with the coding agents I already use, including Claude Code, Codex and OpenCode. Five things convinced me to switch.

## 1\. I want a chat view, not a terminal view 💬

![A Claude Code session in Herdr, shown as terminal text with tool calls and file paths mixed into the agent’s answer.](./image-02.png)
_Herdr: a Claude Code session in a terminal pane_

![The same session in T3 Code, shown as a chat with a rendered project timeline and a thread details card on the right.](./image-03.png)
_T3 Code: the same session as a chat, with a rendered project timeline_

Herdr’s pitch is that every agent gets a real terminal, not a wrapped interpretation of one. That is a fair design choice. It is also the one I disagree with for my own use. Plans, tool calls and long diffs scroll past as terminal text, and I lose my place. Anyone who has worked in a terminal before knows that scrolling through terminal output sucks!

T3 Code renders the same Claude Code session as a threaded chat with Markdown, a diff panel and a file panel. It felt like the VS Code extension again.

There is still a terminal drawer for the times I do want a shell. T3 Code also lets agents render interactive HTML visualizations directly inside the chat. I find this particularly useful when I’m trying to learn something new.

## 2\. Two subscriptions and a local model, all in one window 🤖

![A T3 Code thread where Claude Code on Opus 5.5 has started a code review subagent on GPT 6.3 Astra, with the running subagent listed under Lineage on the right.](./image-04.png)
_Claude Code (Opus 5.5) delegating a code review to Codex (GPT-6.3 Astra)_

I use Claude Code and Codex through my existing subscriptions. I also run Qwen3.6-35B-A3B locally in [LM Studio](https://lmstudio.ai/models/qwen/qwen3.6-35b-a3b). For smaller tasks like drafting commit messages, summarizing diffs or making straightforward documentation changes, I use Qwen and save my Claude Code and Codex quotas for more demanding work.

The local setup has one extra step. Once LM Studio’s local server is running, [OpenCode can discover the model](https://opencode.ai/docs/providers/). I can then select Qwen under OpenCode in T3 Code. If I switch providers mid-thread, T3 Code carries over relevant context from the conversation.

An agent can also delegate tasks to other providers through delegate\_task, so I can request a cross-model review with a single prompt.

I can also check the usage limits for both paid subscriptions in one place.

## 3\. Worktrees stopped being my job 🌳

![T3 Code’s Worktrees settings, with “Delete worktrees with deleted threads” and “Delete merged worktrees” turned on and “Delete inactive worktrees” turned off.](./image-05.png)
_Automatic worktree cleanup settings_

I prefer giving each parallel agent its own checkout so they don’t interfere with each other’s changes. I had to keep track of which branch belonged to which worktree, which worktrees were stale and which ones still had uncommitted changes. At one point, I had accumulated so many worktrees that I spent half a day cleaning them up just to reclaim disk space.

In T3 Code, I choose between **Current checkout** and **New worktree** when I start a thread. If I begin in the main checkout and the task grows, a worktree handoff moves the thread onto its own branch.

Automatic cleanup is off by default. I turned it on, so T3 Code now deletes a worktree when its pull request is merged or its thread is deleted, and keeps any worktree that still has local changes. It can also remove worktrees that have been inactive for a set number of days.

## 4\. My old gaming laptop is now a dev server 🎮

![Diagram: a MacBook running the T3 Code desktop app and a phone running the T3 Code mobile app both connect over Tailscale to a gaming laptop, which runs the T3 Code server, the coding agents and an Android emulator.](./image-06.png)
_My remote development setup_

I had an old gaming laptop lying around, and I’d already [set it up as a remote server](https://nikhiladigaz.medium.com/i-turned-my-old-gaming-laptop-into-a-local-cloud-for-my-macbook-7fc4e0018916). It now runs the T3 Code server, the agents and some emulators. My MacBook stays cool and quiet.

Three parts make this practical:

-   **Remote environments.** The desktop app on my MacBook and the T3 Code mobile app on my phone both [connect to the server over Tailscale](https://t3.codes/docs/remote-access), so I can follow the same threads from either.
-   **Port forwarding.** From the Servers list, I can forward a dev server’s port on my gaming laptop to localhost on my MacBook.
-   **The Device panel.** The emulator runs on the remote machine, and I view and tap it from the right panel. Agents can drive it too, if I allow that in settings.

> _One of the first things I did after installing T3 Code was disable telemetry. On my Mac, I added the following line to_ _~/.zshrc and restarted the app._

```bash
export T3CODE_TELEMETRY_ENABLED=false
```

> _That covers the desktop app. The T3 Code server reads its own environment, so if your agents run on another machine, set the same variable there before the server starts._

## 5\. I can see what’s running 👀

![A T3 Code thread running a Codex review subagent and a Vite dev server. The right panel lists localhost:5173 under Servers and the running review under Lineage.](./image-07.png)
_Subagents and running servers in the right-hand panel_

Agents start things. Subagents, dev servers, watchers. I’d often only find out about a dev server when I tried to start another one on the same port. Subagents were a similar story in the Herdr desktop app. Unless I explicitly asked Claude Code to spawn them in separate Herdr panes, it ran them in the background, where I couldn’t see them.

T3 Code makes it easier to keep track of what’s running. Subagents appear as cards in the timeline and under **Lineage** in thread details, with elapsed time, model and tools used. The **Servers** section [lists the ports](https://t3.codes/docs/remote-access) held by processes that the thread’s agents and terminals started.

## What else earned its place ✨

These were not reasons to switch, but they fit how I work.

-   Previewing changes in the embedded browser.
-   Reviewing diffs, leaving comments and pushing changes from a single pane.
-   Moving an idle thread, including uncommitted changes, to another machine.
-   Queuing prompts or steering an agent mid-task.
-   Managing agents from my phone.

## Why not just extend Herdr or use Orca? 🤔

I could have built most of this on Herdr. The Herdr TUI has plugins and a socket API that agents can drive, and the desktop app has a [large gallery of community mods](https://herdr.dev/gallery/?type=mods). That is the appeal for many people. For me, it meant my agent tooling would become another side project to maintain.

I also tried [Orca](https://github.com/stablyai/orca). It covers similar ground: worktrees, SSH, a phone app, plus an editor, an embedded browser and GitHub and Linear views. The interface showed me more than I wanted at once.

## Trade-offs and limitations ⚖️

The switch has costs.

-   T3 Code is an Electron app. One thing I miss about Herdr is the flexibility to choose between its desktop app and running the Herdr TUI inside my favorite terminal.
-   T3 Code is early software. Features and provider support change often, and bugs show up.
-   Herdr can run virtually any CLI agent. T3 Code’s chat view requires either native provider support or an ACP-compatible agent. Other CLI agents still run in its terminal drawer, just without the chat view.
-   I still use the Codex desktop app for tasks that involve computer use, as I find it particularly good at handling them.
-   There’s always a risk that AI providers could change their terms of service and restrict the use of their subscriptions through third-party orchestration tools. However, this isn’t a risk unique to T3 Code.

If you live in the terminal and like it there, tools like Herdr & Rex are still a great choice. I wanted my agents in a chat window, my models in one place, easy remote development and my worktrees managed for me.

I can now run Claude Code, Codex and a local Qwen model from the same interface, offload work to an old gaming laptop and check on my agents from my phone.

That’s enough for me to stick with T3 Code for now 🤓
