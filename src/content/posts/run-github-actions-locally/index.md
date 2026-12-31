---
title: "Stop Commit-Spamming your CI: Run your GitHub Actions Locally"
description: "Test a GitHub Actions workflow on your laptop with act and Docker. Run one job, select a Node.js version and see what still needs a hosted runner."
pubDate: 2026-06-06
topics: ["Developer Tools", "Infrastructure"]
tags: ["GitHub Actions", "CI"]
cover: "./image-01.png"
coverAlt: "Stop Commit-Spamming your CI: Run your GitHub Actions Locally"
mediumUrl: "https://nikhiladigaz.medium.com/stop-commit-spamming-your-ci-run-your-github-actions-locally-32ec837f469e"
---

If you’ve used GitHub Actions before, I’m sure you have looked at a repository’s git commit history and found a string of consecutive commits that look like this

-   Fix CI typo
-   Fix CI typo again
-   Testing GitHub Actions environment variables

If you build apps for the modern web, you’ve been there. Modifying a .github/workflows/ YAML file usually triggers a brutal feedback loop. Write code, commit, push, wait for a runner to pick it up, watch it fail on an environment variable error, and repeat 🤕

This is when I came across [**act** (by Nektos),](https://github.com/nektos/act) a brilliant tool that reads your local GitHub Actions workflows and spins up equivalent local Docker containers to run them right on your machine. The feedback loop drops from 5 minutes to 5 seconds. The tool is pretty popular with over 70k+ stars on GitHub 🌟

Let’s see how to use this in a real full-stack workflow and execute it perfectly without a single git push.

### The Setup: Creating a Real CI Workflow 💻

Let’s build a typical full-stack Node.js workflow. We want to run linting and code validation first. If and only if those pass, we want to spin up an integration test that uses a matrix strategy (testing multiple Node versions) and talks to a local mock service or handles Docker commands.

Create a file at .github/workflows/ci.yml

```
name: Production CI Pipeline

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  lint:
    name: Code Quality check
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install & Lint
        run: |
          npm ci
          npm run lint --if-present

  test:
    name: Integration Testing
    needs: lint
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [18, 20]
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js (v${{ matrix.node-version }})
        uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node-version }}

      - name: Install Dependencies
        run: npm ci

      - name: Run Integration Tests
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
          API_KEY: ${{ secrets.INTERNAL_API_KEY }}
        run: npm run test:integration
```

### Installing and Initializing

First, ensure you have Docker Desktop (or Docker Engine) running on your system, as act relies entirely on the Docker API to pull and run runner images.

Install act using your favorite package manager:

```
# macOS (Homebrew)
brew install act

# Windows (Chocolatey)
choco install act-cli

# Linux
curl -s https://raw.githubusercontent.com/nektos/act/master/install.sh | sudo bash
```

The first time you type act into your terminal inside your repository, it will ask you to choose a default runner image. This is where most developers get tripped up because the choices are labeled vaguely:

-   **Micro** (~200MB): Contains only Node.js. Almost all external GitHub Actions will fail because tools like curl , git or docker are missing.
-   **Medium** (~500MB): A great balance. Includes standard bash utilities and core build setups.
-   **Large** (~18GB+): A full mirror of GitHub’s actual runners.

> Start with the **Medium** image. If your steps require advanced platform-specific dependencies, you can dynamically target a full image in your config later.

### The Command Toolkit: Running Specific Parts of your CI

You rarely want to run your entire massive pipeline every single time you change a single file. act provides incredible granular flags 🏳️

**List All Jobs**

Before running anything, verify what act detects in your repository

```
act -l
```

This prints a clean table showing the Stage, Job ID, and the Event that triggers it.

![The terminal lists two GitHub Actions jobs, their workflows and the push and pull request events that trigger them.](./image-02.png)
_Command output_

**Run a Specific Event ⛓️**

To simulate what happens when a pull request is opened:

```
act pull_request
```

**Run a Single Target Job (Skipping Dependencies) ❶**

If you are iteratively fixing a broken integration test, you don’t want to wait for the lint job to pass every single time. Force act to run _only_ the test job using the -j flag:

```
act -j test
```

**Isolate a Matrix Variant**

Our workflow checks both Node 18 and Node 20. Running both takes extra computing juice. Isolate a single node matrix tier directly from your terminal

```
act -j test --matrix node-version:20
```

**Dealing with Secrets and Environment Variables 🤫**

Look at your workflow file. The test step expects ${{ secrets.DATABASE\_URL}} and ${{secrets.INTERNAL\_API\_KEY}} . When executed locally, GitHub isn’t there to inject these from your repository settings, resulting in immediate script failures.

The documentation suggests passing individual strings via -s MY\_SECRET=value , but typing that repeatedly is incredibly tedious. Instead, leverage a local configuration file.

Create a .secrets file in the root of your project (and immediately add it to your .gitignore so it never gets pushed to production).

```
# .secrets - Local environment variables for act
DATABASE_URL=postgresql://postgres:password@localhost:5432/test_db
INTERNAL_API_KEY=local_dev_mock_key_123
```

Now, point act directly at your local file:

```
act --secret-file .secrets
```

act will parse the keys and seamlessly inject them into your container execution runtime.

**Handling Docker-in-Docker (DinD) 🐳**

act also supports testing steps that actually run a Docker command (e.g, spinning up a temporary Redis container or running docker build ). Since act runs your workflow inside a Docker container, executing a Docker command inside it creates a nested “Docker-in-Docker” paradox. Your execution will crash, saying docker:command not found or cannot connect to the Docker daemon .

To fix this, you must explicitly pass the extended privileged flags to the container runtime and pass your host’s Docker socket through the runner.

Run your job with these container arguments appended:

```
act -j test --container-options "--privileged -v /var/run/docker.sock:/var/run/docker.sock"
```

This mounts your host machine’s actual Docker daemon (docker.sock) into the act runner, letting your local steps execute sibling Docker containers natively.

### Bonus: The VSCode extension 🚀

If you’re more of a visual person and do not prefer running commands in the terminal, there’s a really cool VSCode extension that lets you run these workflows inside your IDE. You can grab the [GitHub Local Actions extension](https://marketplace.visualstudio.com/items?itemName=SanjulaGanepola.github-local-actions) to get started.

![The GitHub Local Actions extension shows workflows in the VS Code sidebar and the running job’s output in the terminal.](./image-03.png)
_Checkout the left sidebar!_

### The Catch: Where "act” Hits a Wall 🧱

As powerful as act is, it isn't a silver bullet, and it won't completely replace your remote CI runs. Because it emulates GitHub’s infrastructure inside local Docker containers, you’re bound to run into a few friction points:

-   **The Heavyweight Runner Dilemma:** If your workflow relies on complex, platform-specific dependencies, the default Medium image won't cut it. Upgrading to the full Large image means sacrificing over **18GB of disk space**, which can easily bog down a local machine.
-   **Complex Pipeline Failures:** If you have massive, multi-stage workflows with intricate conditional sequencing (if expressions), heavy matrix configurations, or nested jobs.<job\_id>.needs dependencies, act can sometimes misparse the execution order or choke on the logic.
-   **Context and Env Differences:** Certain default GitHub environment variables and context objects (like specific github.event properties) aren't fully populated locally. If your scripts rely heavily on deep GitHub metadata, they might fail locally simply because the data doesn't exist.
-   **No Native macOS/Windows Runners:** If you are building mobile apps or need to test native Windows/macOS workflows, act won't help you out of the box since it relies strictly on Linux-based Docker containers.

> **The Golden Rule:** Use act to rapidly prototype syntax, catch YAML typos, and test isolated job scripts. But always treat your actual GitHub remote repository as the source of truth for the final green checkmark.

### Conclusion

While act won't completely eliminate the need for an occasional remote testing run on complex pipelines, moving your day-to-day workflow validation to your local machine saves your most valuable asset: **time**

Give it a spin on your next project, set up a .secrets file, and keep your git history clean. Your team (and your DevOps lead) will thank you 🤩
