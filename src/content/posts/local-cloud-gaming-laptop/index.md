---
title: "I Turned My Old Gaming Laptop Into a Local Cloud for My MacBook"
description: "I moved PostgreSQL, Redis, Typesense and an embedding model to my old gaming laptop. A few TCP tunnels let my MacBook keep talking to localhost."
pubDate: 2026-09-06
topics: ["Infrastructure", "Personal"]
tags: ["Cloud", "Homelab"]
mediumUrl: "https://nikhiladigaz.medium.com/i-turned-my-old-gaming-laptop-into-a-local-cloud-for-my-macbook-7fc4e0018916"
---

_PostgreSQL, Redis, Typesense, and even a small embedding model now run on a gaming laptop from 2018, while my MacBook continues talking to_ _localhost._

![A MacBook connects through tcptunnel to a gaming laptop running databases, search and a local model.](./image-01.png)

I have an Acer Predator Helios 300 from 2018. Eight years ago, it was a beast capable of running AAA titles in ultra settings 🔥

Today it sits in a strange category of hardware.

It’s too slow to run any modern AAA title comfortably and too outdated to run the kind of large local LLMs that I want to experiment with. And since I use a MacBook for development these days, there was no reason to use the Predator as a daily driver 😕

So it mostly sits around collecting dust. Then I came across this tiny program written in C called [tcptunnel](https://github.com/vakuum/tcptunnel).

To put it simply, its job is to **listen on one port and forward the traffic to another host and port ⏩**

This idea made me look at my old Predator differently. Instead of asking “What modern workloads can this old laptop support?” I started to ask, “What can I move off of my Mac to make it consume fewer resources?”

This is where I started turning my laptop into a local cloud for my MacBook. Today, it runs:

-   PostgreSQL
-   Typesense
-   Redis
-   Docker
-   Ollama
-   Google’s EmbeddingGemma model

Meanwhile, I still do development on my Mac, and from my app’s perspective, nothing has changed.

My app still talks to:

```
localhost:5432 --postgresql
localhost:8108 --typesense
localhost:6379 --redis
localhost:1234 --lmstudio
```

None of these services are actually running on my Mac anymore.

## The Setup

The setup is straightforward. My MacBook runs the application code while the Predator runs the required infrastructure.

![The MacBook forwards local ports over the LAN to PostgreSQL, Redis, Typesense and Ollama on the Acer laptop.](./image-02.png)

I didn’t even need to install Linux on my Predator, the existing Windows 10 does the job. I installed Docker Desktop and ran this simple docker-compose.yml file.

```
services:
  postgres:
    image: postgres:16
    restart: unless-stopped
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: app
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    ports:
      - "6379:6379"

  typesense:
    image: typesense/typesense:30.1
    restart: unless-stopped
    ports:
      - "8108:8108"
    environment:
      TYPESENSE_API_KEY: development-key
      TYPESENSE_DATA_DIR: /data
    volumes:
      - typesense_data:/data

volumes:
  postgres_data:
  typesense_data:
```

Then:

```bash
docker compose up -d
```

Got the local IP of my Predator using the ipconfig command:

```
192.168.0.10
```

At this point, I could connect directly to:

```
192.168.0.10:5432
192.168.0.10:8108
192.168.0.10:6379
```

One of the reasons I did not want to do this is because I use this wonderful tool by JetBrains called [DataGrip](https://www.jetbrains.com/datagrip/) to manage all my data source connections in a single place. Back when I had the required data sources setup in my Mac, I already created the required data sources setup with proper host, database, and password configuration for my data sources.

I did not want to go through the hassle of changing that again.

### Making Remote Services Look Local

Installed tcptunnel on my Mac using Homebrew:

```
$ uname -mrs
Darwin 25.2.0 arm64

$ brew --version
Homebrew 6.0.22

$ brew update
$ brew info tcptunnel
$ brew install tcptunnel
$ tcptunnel --version
$ tcptunnel --help
$ file $(which tcptunnel)
/usr/local/bin/tcptunnel: Mach-O 64-bit executable x86_64
```

Now, forward the PostgreSQL port like this:

```
tcptunnel \
  --local-port=5432 \
  --remote-host=192.168.0.10 \
  --remote-port=5432 \
  --bind-address=127.0.0.1 \
  --stay-alive
```

Now: localhost:5432 on my Mac automatically forwards to 192.168.0.10:5432 on the Predator.

The same thing works for Redis and Typesense:

```
tcptunnel \                                                                                                                                                                          ─╯
  --local-port=1234 \
  --remote-host=192.168.0.10 \
  --remote-port=1234 \
  --bind-address=127.0.0.1 \
  --stay-alive

# curl http://localhost:8108/health -- Still works on my Mac!

tcptunnel \
  --local-port=6379 \
  --remote-host=192.168.0.10 \
  --remote-port=6379 \
  --bind-address=127.0.0.1 \
  --stay-alive
```

This allows my app configuration and DataGrip configuration to remain unchanged.

```
DATABASE_URL=postgresql://dev:dev@localhost:5432/app
REDIS_URL=redis://localhost:6379
TYPESENSE_HOST=localhost
TYPESENSE_PORT=8108
```

### Adding EmbeddingGemma

While the Predator isn’t powerful enough to run the latest and greatest large local LLMs, it's more than capable of running a small embedding model.

So I installed [LM Studio](https://lmstudio.ai/) and pulled [EmbeddingGemma](https://deepmind.google/models/gemma/embeddinggemma/). Loaded the model and started the server. Remember to bind the server to 0.0.0.0

Then, using tcptunnel :

```
tcptunnel \
  --local-port=1234 \
  --remote-host=192.168.0.10 \
  --remote-port=1234 \
  --bind-address=127.0.0.1 \
  --stay-alive
```

Now I can generate embeddings from my MacBook using:

```
curl http://localhost:1234/v1/embeddings \
  -H "Content-Type: application/json" \
  -d '{
    "model": "text-embedding-google_embeddinggemma-300m-qat",
    "input": "How does semantic search work?"
  }'
```

### Starting Everything With One Command

Instead of starting every tunnel manually, I use a small shell script:

```
#!/bin/bash

SERVER=192.168.0.10

# Postgres
tcptunnel \
  --local-port=5432 \
  --remote-host=$SERVER \
  --remote-port=5432 \
  --bind-address=127.0.0.1 \
  --stay-alive &

# Redis
tcptunnel \
  --local-port=6379 \
  --remote-host=$SERVER \
  --remote-port=6379 \
  --bind-address=127.0.0.1 \
  --stay-alive &

# Typesense
tcptunnel \
  --local-port=8108 \
  --remote-host=$SERVER \
  --remote-port=8108 \
  --bind-address=127.0.0.1 \
  --stay-alive &

# LM Studio
tcptunnel \
  --local-port=1234 \
  --remote-host=$SERVER \
  --remote-port=1234 \
  --bind-address=127.0.0.1 \
  --stay-alive &

wait
```

Then I just run chmod +x start-infra.sh and:

```
./start-infra.sh
```

I’ve also configured my Predator to use a static IP address so that it doesn’t keep changing.

### A Few Things to Keep in Mind

If you’re trying something similar, here are a few practical details worth handling.

1.  Keep the older laptop plugged in and disable automatic sleep.
2.  Prefer Ethernet instead of Wi-Fi since it makes more sense for a machine that is effectively acting as a server.
3.  **Do not expose these services to networks you don’t trust.**
4.  tcptunnel is a simple TCP forwarder, not a VPN. It does not encrypt traffic.
5.  If the containers are reachable from the Windows machine itself but not from another device on the LAN, check the Windows network profile. Mine was set to **Public**, which blocked inbound access to the Docker published ports. Switching the network to **Private** fixed it immediately.

This setup makes sense on my trusted local network. If I wanted to access the Predator remotely over the internet, I would prefer something like [Tailscale](https://tailscale.com/) instead.

## Was It Worth It?

For me, yes.

The biggest benefit is that my MacBook no longer runs every supporting service for every project. That means less RAM and CPU usage on my Mac, less background Docker overhead, and slightly more breathing room during development.

I could probably keep at least two more Chrome tabs open now 🤪

It also gave an old laptop a useful second life. It was tough to digest the fact that the laptop that once conquered GTA V is struggling to run newer games (thanks to ray tracing and NVIDIA)

However, the part I like the most is that none of this changed how I develop. My code still runs locally, my tools still connect tolocalhost and if I decide to move one of these services back to my Mac tomorrow, I can just stop the corresponding tunnel instead of fighting with configuration files.
