---
title: "Goodbye Docker*"
description: "I moved PostgreSQL and Typesense from Docker to Apple’s container tool on my Mac. Here’s what changed with memory use, networking and volume mounts."
pubDate: 2026-07-03
topics: ["Infrastructure", "Developer Tools"]
tags: ["Docker", "Containers"]
cover: "./image-01.jpg"
coverAlt: "Goodbye Docker*"
mediumUrl: "https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144"
---

If you’re a Mac user, it might be time to say goodbye to Docker\* (terms and conditions apply). Apple just released v1.0.0 of their [native containers open source project](https://github.com/apple/container), and things are looking good! 🌟

Docker Desktop on macOS is fundamentally different from Docker on Linux. Because macOS lacks native Linux kernel primitives like [**Namespaces**](https://en.wikipedia.org/wiki/Linux_namespaces) (which isolate processes) and [**Cgroups**](https://en.wikipedia.org/wiki/Cgroups) (which limit resources), Docker has to spin up a “compatibility layer”.

Docker has to run a hidden Linux virtual machine (using [LinuxKit](https://github.com/linuxkit/linuxkit)) in the background. Every container you run actually lives inside this single Linux VM. This VM consumes CPU and RAM even when you aren’t running heavy workloads. You also pay a “translation tax” for file system access and networking because data has to pass from macOS through the Linux VM, and into the container 📉

### Enter Apple container 🍏

Apple’s new project takes a different route by leveraging the macOS [Virtualization.framework](https://developer.apple.com/documentation/virtualization). This framework provides high-level APIs for creating and managing virtual machines (VMs) on Apple silicon and Intel-based Mac computers.

Instead of one massive “mother” VM, Apple launches a micro-VM for every single container. These are stripped-down, lightweight VMs that boot almost instantly. When the container stops, the VM dies, and the resources are reclaimed by macOS instantly. There’s no long-running “daemon” consuming your precious resources in the background ✅

<iframe src="https://datawrapper.dwcdn.net/17iMI/2/" title="Chart" loading="lazy" class="article-embed" height="420"></iframe>

**Less talk, more action!**

Let’s see how we can convert existing Docker containers to Apple containers.

I have two containers in my system currently. A [PostgreSQL](https://www.postgresql.org/) database container and a [Typesense](https://typesense.org/) search engine container. Currently, I’m using Docker Engine to run these containers, and this is how much memory it’s consuming 😰

![Activity Monitor shows Docker’s virtual machine using 7.81 GB of memory.](./image-02.png)
_Docker Desktop destroying my RAM 🔪_

Let’s switch both to use Apple containers and see if it makes a difference. One great thing about Apple containers is that it’s [**OCI**](https://opencontainers.org/) **(Open Containers Initiative) compliant**, i.e., you can pull and run standard Docker/OCI images just fine. No need to build projects and create containers from scratch.

Download the latest signed installer package for container from the [GitHub release page](https://github.com/apple/container/releases).

Now start the system service using this command. The first time you run this, the system automatically downloads a Linux kernel to boot the guest environment.

```bash
container system start
```

Now, pull the Typesense and Postgres images using this command:

```bash
container image pull typesense/typesense:30.2

container image pull postgres:16
```

Similar to docker images command, you can view your container images using:

```bash
container image list 
```

Now let’s run the PostgreSQL container:

```
container run -d \                                                                                                                                                                   ─╯
  --name local_postgres \
  -e POSTGRES_USER=admin \
  -e POSTGRES_PASSWORD=admin123 \
  -e POSTGRES_DB=testdb \
  postgres:16
```

The **Typesense** container requires a data directory to be supplied when running. Without this, the container will not start. However, we cannot directly use the --data-dir flag like Docker because the Apple container tool does not automatically mount your host’s local directories into the micro-VM unless you explicitly tell it to. If you try using the data directory flag directly, Typesense will look inside the isolated micro-VM for a folder named /data and fail to run:

```bash
container run -d \
  --name my-typesense \
  -v /Users/yourname/typesense-data:/data \
  typesense/typesense:30.2 \
  --data-dir=/data \
  --api-key=xyz \
  --enable-cors
```

**_Note: Ensure the folder exists on your host before running the command, as the container engine won’t create it for you._**

You can check the running containers using this command:

```bash
container ls
```

Now, to access these, you need to get the internal IP address of the individual containers from the above command. Since Apple Container Tool runs each service in its own isolated micro-VM, it doesn’t use the traditional port mapping you are used to in Docker Desktop.

```
ID              IMAGE                               OS     ARCH   STATE    IP               CPUS  MEMORY   STARTED
local_postgres  docker.io/library/postgres:16       linux  arm64  running  192.168.64.4/24  4     1024 MB  2026-07-03T04:28:07Z
my-typesense    docker.io/typesense/typesense:30.2  linux  arm64  running  192.168.64.7/24  4     1024 MB  2026-07-03T04:32:27Z
```

Now you can point your database client to 192.168.64.4:5432 and your Typesense client to 192.168.64.7:8108 to access the services! 🤩

Because these micro-VMs are isolated, they don’t share the host network’s stack. We don’t need to worry about port conflicts anymore (you could technically have 4 postgres containers running in the same port!)

I checked the memory usage after running the containers using the container stats command, and the difference was massive! 🔥

![Container statistics show PostgreSQL using about 157 MiB and Typesense about 120 MiB.](./image-03.png)

Like everything in life, this is not perfect. Let’s see what’s lacking in Apple containers 🫠

### Cons:

-   No docker-compose . If your workflow relies on multi-service stacks, you will have to manage them manually or wait for the product to mature.
-   Networking quirks: Because each container is its own VM, container-to-container communication isn’t as “plug-and-play” as it is on a shared Docker bridge network
-   You lose common Docker convenience flags like --privileged , built-in health checks, etc.
-   Small-file performance: Because each container uses a formal block device (EXT4), heavy I/O operations (like npm install ) can sometimes feel slower than Docker’s cached filesystem.

### The Future of Development on macOS

We are witnessing a shift from the era of “heavy” virtualization to a future where containerization feels as lightweight as opening a native application.

While we lose some of the convenience of the mature Docker ecosystem, the trade-off is a system that stays fast, responsive, and thermally cool, even with a suite of services running in the background. As the Apple container ecosystem matures, these trade-offs will hopefully diminish, fully eliminating the need for Docker Desktop 🐳

### Modern Alternatives & Complementary Tools

If you are looking to experiment with this native container approach but aren’t quite ready to live entirely in the terminal, the community is already building tools to fill the gaps 🔧

-   [**ContainerDesktop**](https://sembsa.github.io/ContainerDesktop/): A very nice desktop app to manage native apple containers.
-   [**Apple Container Manager (VS Code Extension)**](https://marketplace.visualstudio.com/items?itemName=Awei-Sumaho.apple-container-manager)
-   [**OrbStack**](https://orbstack.dev/)**:** Convenience of Docker Desktop but with significantly better performance. It uses its own lightweight virtualization and integrates heavily with macOS.
-   [**Colima**](https://github.com/abiosoft/colima) **/** [**Lima**](https://github.com/lima-vm/lima): These projects bridge the gap between Docker Desktop bloat and pure manual management. **Lima** provides a way to run Linux virtual machines with automated file sharing and port forwarding, while **Colima** uses **Lima** to provide a standard Docker CLI experience without the heavy Docker Desktop overhead. They are excellent middle-ground solutions if you aren’t ready to drop docker-compose yet.

Be brave and make the switch!
