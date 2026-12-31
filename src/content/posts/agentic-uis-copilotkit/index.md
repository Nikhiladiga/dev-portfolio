---
title: "Beyond the Chatbox: Building Agentic UIs with React and CopilotKit"
description: "Give an AI assistant access to a React to-do list with CopilotKit. Connect a local model, share live state and let the assistant add tasks."
pubDate: 2026-06-27
topics: ["AI", "Web"]
tags: ["AI", "React", "CopilotKit"]
cover: "./image-01.png"
coverAlt: "Beyond the Chatbox: Building Agentic UIs with React and CopilotKit"
mediumUrl: "https://nikhiladigaz.medium.com/beyond-the-chatbox-building-agentic-uis-with-react-and-copilotkit-d168a8e7f14a"
---

If you’re still building simple chatbots in your application, you’re at risk of falling behind. When chatbots were first introduced, it felt like magic. A simple bubble that could answer any question about your product (provided you’ve trained it properly) without human intervention?! This was a groundbreaking moment for everyone, but in this day and age of rapid advancements, a simple chatbot feels very 2023-ish. Standard chatbots live in an isolation ward on the bottom-right corner of your screen. They can talk about your app, but they can’t drive it 🤖

This is where **Agentic UI** comes in.

With Agentic UI, instead of the user navigating a complex dashboard, the AI agent interacts directly with the application state, rendering context-aware components on the fly based on what the user wants to achieve.

You can build this without rewriting your entire state management from scratch using [**CopilotKit**](https://www.copilotkit.ai/)! 🪁

**CopilotKit** is an open-source framework designed to help developers build Agentic UIs and integrate production-ready AI copilots directly into your apps. **CopilotKit** is special because it connects the LLM directly to your application’s state, frontend actions, and UI components. This allows the AI agent to actively “see” what’s on the screen and perform actions on behalf of the user!

Apart from React, **CopilotKit** also supports other popular frameworks like Next.js, Angular, Vue, React Native, etc.

Let’s see how this works in action by building a simple to-do list app using Next.js and wiring the framework to handle actions. 🎬

![](https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMjBiM3A1dWN2YWVhMW5oaHB6bW4wNWdiMjNsMDY3NTdpMWZ1MWNzNCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/ABVK96HgZvWI9SBbXr/giphy.gif)

In true Vibe Coder fashion, let’s ask an LLM to create a sample Next.js to-do list application for us. This is what **Antigravity** gave me.

![TaskFlow’s initial dashboard with a new task form, status filters and a list of five tasks.](./image-02.png)

Let’s start integrating CopilotKit. The framework provides a set of React hooks and primitives to establish two-way communication between your app and the AI:

-   useCopilotReadable **(State as Context)** Lets you pass your live React state (like a list of tasks, user profile, etc) to the LLM. This gives the AI real-time context it needs to answer questions accurately without manual user input.
-   useCopilotAction **(AI-Driven automation)** Allows you to register frontend functions that the AI can call under the hood. For example, if a user tells the copilot to “delete all expired tasks”, the LLM can invoke the exact state-modifying function you’ve defined.
-   **Generative UI (Dynamic components)**. Instead of returning plain text, the AI can render custom, interactive React components directly inside the chat or application layout (rendering a live “Preview & Confirm” modal before executing an action)

To begin, let’s look at the [official docs](https://docs.copilotkit.ai/quickstart),

1.  **Install the required dependencies**

```bash
npm install @copilotkit/react-core @copilotkit/react-ui @copilotkit/runtime
```

2\. Create a .env file and add the following. Since I did not want to spend tokens for testing, I set up a small local LLM ([**qwen/qwen3–1.7b**](https://lmstudio.ai/models/qwen/qwen3-1.7b)) using [LMStudio](https://lmstudio.ai/) and used that instead. The framework also supports setting up models from other providers, such as Anthropic and OpenRouter.🚏

```
OPENAI_API_KEY=<your lmstudio api key>
BASE_URL=http://127.0.0.1:1234/v1
MODEL_ID=qwen/qwen3-1.7b
```

**3\. Set up Copilot Runtime.** To process requests safely, we need to create a server-side route. In a Next.js App Router setup, create a new route at app/api/copilotkit/route.ts

The server can also be set up in a standalone Express project if you do not want to use Next.js and instead prefer plain React.

We will use the @copilotkit/runtime package to instantiate the runtime. Since we are testing with a local model running on LMStudio, we'll hook it up using standard OpenAI-compatible configurations.

```
import {
  CopilotRuntime,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";
import { BuiltInAgent } from "@copilotkit/runtime/v2"; 
import { NextRequest } from "next/server";
import { createOpenAI } from "@ai-sdk/openai"; 

const customProvider = createOpenAI({ 
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.BASE_URL,
}); 

const agent = new BuiltInAgent({
  model: customProvider(process.env.MODEL_ID), 
});

const runtime = new CopilotRuntime({
  agents: { default: agent }, 
});

export const POST = async (req: NextRequest) => {
  const { handleRequest } = copilotRuntimeNextJSAppRouterEndpoint({
    runtime,
    endpoint: "/api/copilotkit",
  });

  return handleRequest(req);
};
```

4\. **Connect the Frontend (`<CopilotKit/>` Provider) 🔗**

Now that our backend endpoint is living at /api/copilotkit, we need to point our React application to it. Head to your root layout or entry file and wrap your component tree with the CopilotKit provider.

```
import { CopilotKit } from "@copilotkit/react-core/v2";
import "@copilotkit/react-core/v2/styles.css"; // Don't forget the styling!

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* Point the runtime URL to your newly created API endpoint */}
        <CopilotKit runtimeUrl="/api/copilotkit">
            {children}
        </CopilotKit>
      </body>
    </html>
  );
}
```

**5\. Now add the chat interface 💬**

```
import { CopilotSidebar } from "@copilotkit/react-core/v2"; 

export default function Page() {
  return (
    <main>
      <h1>Your App</h1>
      <CopilotSidebar />
    </main>
  );
}
```

This is how the folder structure for my to-do list app looks right now 📁

```
.
├── AGENTS.md
├── app
│   ├── api
│   │   └── copilotkit
│   │       └── route.ts
│   ├── favicon.ico
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── CLAUDE.md
├── components
│   ├── TaskForm.tsx
│   ├── TaskHeader.tsx
│   ├── TaskItem.tsx
│   ├── TaskList.tsx
│   ├── TaskStats.tsx
│   ├── TaskToolbar.tsx
│   └── types.ts
├── eslint.config.mjs
├── next-env.d.ts
├── next.config.ts
├── package-lock.json
├── package.json
├── postcss.config.mjs
├── public
│   ├── file.svg
│   ├── globe.svg
│   ├── next.svg
│   ├── vercel.svg
│   └── window.svg
├── README.md
├── tsconfig.json
└── tsconfig.tsbuildinfo
```

Now, we need to expose the state of our todos to the LLM. We can do that by using the useAgentContext hook. Put this in the pages.tsx file.

```
  useAgentContext({
    description: "The list of todo items, including their status, priority, and optional due dates.",
    value: todos as any, // Assuming your state variable name is todos
  });
```

Now, create reusable functions for state modifications. These are basically actions like addTodo, updateTodo, deleteTodo, etc., typical in a React app. In the same page.tsx file:

```
const addTodo = useCallback((text: string, priority: "low" | "medium" | "high" = "medium", dueDate?: string) => {
   const newTodo: Todo = {
      id: Date.now().toString(),
      text: text.trim(),
      completed: false,
      priority,
      dueDate: dueDate || undefined,
   };
   setTodos((prev) => [...prev, newTodo]);
   return newTodo;
  }, []);

const updateTodo = useCallback((id: string, updates: Partial<Omit<Todo, "id">>) => {
   setTodos((prev) =>
      prev.map((todo) => (todo.id === id ? { ...todo, ...updates } : todo))
    );
}, []);

const deleteTodo = useCallback((id: string) => {
  setTodos((prev) => prev.filter((todo) => todo.id !== id));
}, []);
```

Now, we need to make the Agent aware of these methods. CopilotKit provides a nice hook called useFrontendTool for this 🪝

```
useFrontendTool(
    {
      name: "addTodo",
      description: "Add a new todo task to the list.",
      parameters: z.object({
        text: z.string().describe("The description/text of the todo task."),
        priority: z.enum(["low", "medium", "high"]).optional().default("medium").describe("The priority level of the task."),
        dueDate: z.string().optional().describe("Optional YYYY-MM-DD date string for when the task is due."),
      }),
      handler: async ({ text, priority, dueDate }) => {
        const newTodo = addTodo(text, priority, dueDate);
        return `Successfully added todo task: "${newTodo.text}" with ${newTodo.priority} priority.`;
      },
    },
    [addTodo]
  );

useFrontendTool(
    {
      name: "updateTodo",
      description: "Update an existing todo task's properties (like marking it completed, changing text, priority, or due date).",
      parameters: z.object({
        id: z.string().describe("The unique ID of the todo task to update."),
        text: z.string().optional().describe("The new text description of the todo."),
        completed: z.boolean().optional().describe("Whether the todo is completed or not."),
        priority: z.enum(["low", "medium", "high"]).optional().describe("The new priority level."),
        dueDate: z.string().optional().describe("The new due date string (YYYY-MM-DD)."),
      }),
      handler: async ({ id, text, completed, priority, dueDate }) => {
        const updates: Partial<Omit<Todo, "id">> = {};
        if (text !== undefined) updates.text = text;
        if (completed !== undefined) updates.completed = completed;
        if (priority !== undefined) updates.priority = priority;
        if (dueDate !== undefined) updates.dueDate = dueDate;

        updateTodo(id, updates);
        return `Successfully updated todo task with ID ${id}.`;
      },
    },
    [updateTodo]
  );

useFrontendTool(
    {
      name: "deleteTodo",
      description: "Delete a todo task from the list.",
      parameters: z.object({
        id: z.string().describe("The unique ID of the todo task to delete."),
      }),
      handler: async ({ id }) => {
        deleteTodo(id);
        return `Successfully deleted todo task with ID ${id}.`;
      },
    },
    [deleteTodo]
  );
```

Since we receive input from the chatbot, it’s super important to validate it before sending it to the LLM. We use zod to do this.

Voila! 🤩

Bring up the sidebar, type a natural command, and watch the agent take the wheel. Because we’ve mapped our core functions (addTodo, updateTodo, and deleteTodo) directly to the agent's action layer, it doesn't just chat about your list—it executes your intent instantly

![Copilot Chat adds “Finish medium article on CopilotKit” to the bottom of the TaskFlow list.](./image-03.png)
_Add task_

![After the user asks Copilot to mark the article done, the task is checked off and completion rises to 50%.](./image-04.png)
_Update a task_

Isn’t this amazing?! 🤯

Note that the time taken by the local LLM is a bit much (~5–6s). When you switch to actual OpenAI/Anthropic APIs, the response is instant (depending on the model)

## Under the Hood: The AG-UI Protocol 🔍

You might be wondering how a local LLM or a cloud API can seamlessly orchestrate frontend components without breaking standard state loops? It’s powered by the Agentic User Interface (AG-UI) protocol.

Instead of traditional text-streaming, where the model simply dumps a string into a chat window, CopilotKit utilizes AG-UI protocol to stream structured execution frames.

![LM Studio’s developer log shows the task data and instructions CopilotKit sent to the local model.](./image-05.png)
_Check out the input provided by the agent to the LLM_

## Where does this actually fit?

While a to-do list is a great mental model for engineers, the real power of CopilotKit and Agentic UIs shines when applied to complex, data-heavy enterprise apps.

### 1\. Complex Data Filtering and Analytics 📊

Instead of forcing users to click through seven different dropdowns, date pickers, and checkbox filters to find specific information, they can just ask for it.

-   **The Flow:** A user types, _“Show me all high-priority engineering tasks due this week that don’t have an owner assigned.”_ \*
-   **The Action:** The agent parses the state, applies the exact filter parameters under the hood, and instantly mutates the UI view to display the filtered dashboard.

### 2\. Bulk Operations and Staging 📑

Modifying dozens of items manually is tedious. An Agentic UI acts as an intelligent bulk-executor.

-   **The Flow:** A user requests, _“Postpone all my overlapping meetings on Tuesday by two hours.”_
-   **The Action:** The agent loops through the state, identifies the matching items, and can even render a custom generative UI component (like a “Staging Preview” card) for the user to verify the changes before committing them.

The sky is the limit! ✨

## Security Considerations 🔐

1.  **Limit your agent to your web app’s knowledge only**. Do not let it answer general knowledge/unrelated topic questions.

```
const agent = new BuiltInAgent({
  model: customProvider(process.env.MODEL_ID!), 
  prompt: `You are a strict, single-purpose task management assistant.

CRITICAL GUARDRAIL RULES:
1. You are ONLY allowed to answer questions, execute actions, and discuss topics directly related to task/todo management within this application.
2. If the user asks about ANY unrelated topic (including but not limited to general knowledge, sports, world cups, current events, weather, coding help outside the todo app, history, science, etc.), you MUST immediately refuse to answer.
3. For ANY off-topic request or query, you must respond EXACTLY with:
"I am sorry, but I can only assist you with task and todo management within this application."
4. Do not provide any commentary, background information, tips, or partial answers to off-topic questions. Refuse them completely.`
});
```

Add this system prompt, and your bot will already have better guardrails than the McDonald’s bot 😉

![A McDonald’s support chatbot responds to a question about nuggets by writing Python code to reverse a linked list.](./image-06.png)
_Mcdonald’s chatbot_

**2\. Add rate limiters to your chatbots**. Exposing an LLM endpoint directly to the open web is an invitation for high API bills if an automated script decides to spam your endpoint. Because CopilotRuntime runs entirely on your server, you can secure it using standard rate-limiting middleware before requests hit the agent.

**3\. Mask sensitive data and PII**. When an agent reads your application state via useAgentContext, it exposes whatever data is currently in memory to the upstream LLM. If your app allows users to store sensitive information, you must sanitize or mask that data before passing it to the runtime.

**4\. Implement strict authentication.** Never leave your /api/copilotkit endpoint completely open to unauthenticated users. Since the runtime executes tools that can mutate your database, the endpoint should be guarded behind the exact same auth middleware as the rest of your APIs.

**5\. Enforce Role-Based Access Control (RBAC) on Actions.** Auth ensures the user is logged in, but RBAC stops a standard user from telling the agent to execute admin-level mutations. When registering tools with useFrontendTool , always perform a permission check inside the handler before executing the state change.

## Source code 👨‍💻

[https://github.com/Nikhiladiga/copilotkit-medium-article](https://github.com/Nikhiladiga/copilotkit-medium-article)

## Conclusion

The true magic of Agentic UIs isn’t just that they save a few mouse clicks; it’s that they change how users interact with software. You no longer need your users to map out complex navigation routes or memorize dashboard layouts. They just talk to your app, and the interface bends to meet their needs in real-time 🔥

We are just scratching the surface of what’s possible when frontend state meets agentic reasoning. Grab the code, hook up your favorite local or cloud model, and start turning your standard user interfaces into intelligent, collaborative workspaces 🚀
