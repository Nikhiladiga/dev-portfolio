---
title: "ReadySet: Postgres caching that actually stays in sync"
description: "I tested ReadySet on a million rows in PostgreSQL. See how logical replication keeps cached results current and which queries still hit the database."
pubDate: 2026-04-19
topics: ["Infrastructure"]
tags: ["Database", "Redis", "PostgreSQL", "ReadySet"]
cover: "./image-01.png"
coverAlt: "ReadySet: Postgres caching that actually stays in sync"
mediumUrl: "https://nikhiladigaz.medium.com/readyset-postgres-caching-that-actually-stays-in-sync-c21d6b660233"
---

For years, Redis has been the go-to option for caching expensive database queries, and for a good reason. It’s fast, battle-tested, and sits in almost every production stack you’ll encounter.

But anyone who has worked with Redis long enough knows the horrors behind **cache invalidation**, endless debates over the right **caching strategy**, and the **boilerplate code** you write just to keep your cache and database in sync. Redis doesn’t just cache your data; it hands you a second system to maintain 🤦🏽‍♂️

I went looking for a better way and found **ReadySet!**

## What is ReadySet?

ReadySet is a SQL caching layer that sits between your application and your Postgres/MySQL database. Unlike Redis, where you manually decide what to cache, when to invalidate it, and how to keep it consistent with your database, ReadySet handles all of that out of the box! 🤯

![](./image-02.gif)

Under the hood, ReadySet connects to your Postgres database using [logical replication](https://www.postgresql.org/docs/current/logical-replication.html). The same mechanism Postgres uses to sync data between primary and replica nodes. This means ReadySet is always listening for changes in your database, and when data changes, it updates the relevant **caches incrementally**. No TTLs to tune, no invalidation logic to write, no stale data to serve! ✨

Here’s what it looks like under the hood:

-   ReadySet subscribes to your Postgres instance as a replica would.
-   It takes an initial snapshot of your tables into memory
-   Every **INSERT**, **UPDATE,** or **DELETE** in Postgres is streamed to ReadySet in real time.
-   ReadySet uses those changes to update any affected cached query results incrementally.

The other thing that makes ReadySet genuinely interesting is that it is **wire-compatible with Postgres**. Your app doesn’t need a new driver, a new SDK, or any code changes 🛠️

You simply point your connection string at ReadySet instead of Postgres, and it **transparently proxies** queries it can’t cache yet while serving cached results for the ones it can.

![The backend sends queries to ReadySet, which sits between the application and the PostgreSQL server.](./image-03.png)

Let’s look at it in action.

### Setting it up

The easiest way to see this in practice is to get things running using Docker. We’ll spin up a Postgres database and a ReadySet instance using Docker compose, seed it with a million users, and compare query performance before and after caching.

Here’s the docker-compose.yml:

```
version: "3.9"

services:
  postgres:
    image: postgres:16
    container_name: rs_postgres
    environment:
      POSTGRES_USER: myuser
      POSTGRES_PASSWORD: mypassword
      POSTGRES_DB: mydb
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    command:
      - "postgres"
      - "-c"
      - "wal_level=logical"
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "myuser", "-d", "mydb"]
      interval: 5s
      timeout: 5s
      retries: 10

  readyset:
    image: readysettech/readyset:latest
    container_name: rs_cache
    depends_on:
      postgres:
        condition: service_healthy
    ports:
      - "5433:5433"
      - "6034:6034"
    environment:
      UPSTREAM_DB_URL: "postgresql://myuser:mypassword@postgres:5432/mydb"
      LISTEN_ADDRESS: "0.0.0.0:5433"
      PROMETHEUS_METRICS: "true"
      STANDALONE: "true"

volumes:
  pgdata:
```

Notice the wal\_level=logical flag passed to Postgres. This is not optional. Since **ReadySet** relies on logical replication to track changes in real time, without this setting, it simply cannot connect. If you’re using a managed Postgres provider like AWS RDS, you’ll need to set it rds.logical\_replication = 1 in your parameter group.

Now start everything with:

```bash
docker compose up -d
```

Then watch the ReadySet logs until you see the snapshot is complete:

```bash
docker logs -f rs_cache | grep "Streaming replication started"
```

Once you see that line, ReadySet has fully replicated your Postgres data and is ready to start caching queries⚡️

### Seeding the database

To make the performance difference meaningful, we’ll insert one million users with randomised data using Postgres’ built-in generate\_series function.

```
#!/bin/bash

docker exec -it rs_postgres psql -U myuser -d mydb << 'EOF'

CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  first_name  TEXT NOT NULL,
  last_name   TEXT NOT NULL,
  email       TEXT NOT NULL,
  phone       TEXT,
  city        TEXT,
  country     TEXT,
  age         INT,
  created_at  TIMESTAMP DEFAULT NOW()
);

INSERT INTO users (first_name, last_name, email, phone, city, country, age)
SELECT
  first_names[1 + floor(random() * array_length(first_names, 1))::int],
  last_names[1 + floor(random() * array_length(last_names, 1))::int],
  'user' || i || '@' || domains[1 + floor(random() * array_length(domains, 1))::int],
  '+1' || (1000000000 + floor(random() * 9000000000)::bigint)::text,
  cities[1 + floor(random() * array_length(cities, 1))::int],
  countries[1 + floor(random() * array_length(countries, 1))::int],
  18 + floor(random() * 62)::int
FROM generate_series(1, 1000000) AS i,
  LATERAL (SELECT ARRAY['James','Oliver','Harry','Jack','George','Noah','Charlie','Jacob',
                        'Sophia','Emma','Olivia','Ava','Isabella','Mia','Charlotte','Amelia'] AS first_names) fn,
  LATERAL (SELECT ARRAY['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis',
                        'Anderson','Thomas','Jackson','White','Harris','Martin','Thompson'] AS last_names) ln,
  LATERAL (SELECT ARRAY['gmail.com','yahoo.com','outlook.com','icloud.com','proton.me'] AS domains) dm,
  LATERAL (SELECT ARRAY['New York','Los Angeles','London','Toronto','Sydney','Berlin','Tokyo',
                        'Mumbai','Paris','Dubai','Singapore','Barcelona','Lagos','Cairo'] AS cities) ct,
  LATERAL (SELECT ARRAY['USA','UK','Canada','Australia','Germany','Japan','India','France',
                        'UAE','Singapore','Brazil','South Korea','Nigeria','Egypt'] AS countries) co;

EOF
```

Save this as seed.sh, make it executable with chmod +x seed.sh, and run it with ./seed.sh. It should complete in under 10 seconds.

### Seeing it in Action

Now that we have a million users in the database, let’s see what ReadySet actually does to query performance. We’ll run the same query twice. Once directly against Postgres, and once through ReadySet after caching it, and compare the results.

**Step 1: Query Postgres directly**

```bash
docker exec -it rs_postgres psql -U myuser -d mydb
```

Turn on the timing using this command

```
\timing on
```

Run the aggregation query across all one million rows:

```
SELECT country, COUNT(*) as total, AVG(age) as avg_age
FROM users
GROUP BY country
ORDER BY total DESC;
```

Run this a couple of times and take note of the execution time. On a million rows, you should see something in the range of **80–200ms**, depending on your machine, and that’s just the query execution time in isolation. In a real production setup, where your database lives on a remote server like AWS RDS, you’d add network latency and connection overhead on top of that. Every single request your application makes pays this cost.

**Step 2: Connect through ReadySet**

Now connect through Readyset on port 5433. Notice we’re using the readyset hostname because we’re connecting from inside the Docker network:

```bash
docker exec -it rs_postgres psql -h readyset -p 5433 -U myuser -d mydb
```

Follow the same steps again.

```
\timing on
```

Run the query

```
SELECT country, COUNT(*) as total, AVG(age) as avg_age
FROM users
GROUP BY country
ORDER BY total DESC;
```

You’ll notice the time is similar to before. This is expected. ReadySet doesn’t cache **anything automatically**. It proxies uncached queries straight through to Postgres, acting as a transparent middleman until you explicitly tell it what to cache 📑

**Step 3: Cache the query**

This is where things get interesting! Caching a query in ReadySet is as simple as running:

```
CREATE CACHE FROM
SELECT country, COUNT(*) as total, AVG(age) as avg_age
FROM users
GROUP BY country
ORDER BY total DESC;
```

That’s it! No TTL to set, no serialization to think about, no cache key to design. ReadySet has now taken ownership of this query.

**Step 4: Run the query again**

```
SELECT country, COUNT(*) as total, AVG(age) as avg_age
FROM users
GROUP BY country
ORDER BY total DESC;
```

You should now see the execution time drop automatically. Typically **under** **5ms**, sometimes even **sub-millisecond**! 🔥

Same query, same client, same connection, just a different port! This is the entire point. Your application doesn’t need to change a single line of code.

**Step 5: Prove the cache stays fresh**

This is the part that truly separates ReadySet from Redis. Open a second terminal and connect directly to Postgres.

```bash
docker exec -it rs_postgres psql -U myuser -d mydb
```

Insert a new user from Nigeria:

```
INSERT INTO users (first_name, last_name, email, phone, city, country, age)
VALUES ('Test', 'User', 'test@example.com', '+11234567890', 'Lagos', 'Nigeria', 28);
```

Now go back to your ReadySet shell and run the query again:

```
SELECT country, COUNT(*) as total, AVG(age) as avg_age
FROM users
GROUP BY country
ORDER BY total DESC;
```

Nigeria’s count will already reflect the new insert. Instantly, automatically, with no intervention from you. No cache invalidation code, no pub/sub event, no TTL expiry. (Sorry to sound like a broken record 💿)

This is the fundamental shift in thinking. With **Redis**, you own the cache; you are responsible for keeping it honest. With **ReadySet**, Postgres owns the cache, and ReadySet simply keeps up.

**Inspecting what’s cached**

ReadySet ships with a couple of useful commands you can run from the psql shell to inspect its state:

```
-- See all cached queries
SHOW CACHES;

-- See queries ReadySet couldn't cache and proxied to Postgres instead
SHOW PROXIED QUERIES;
```

SHOW PROXIED QUERIES is particularly useful when you’re onboarding ReadySet onto an existing application, it tells you exactly which queries are falling through to Postgres, so you can decide which ones are worth caching next 📈

### Limitations

Like all things in life, nothing is perfect. ReadySet is impressive, but it’s not a silver bullet. Here’s what you should know about it before adopting it in production.

1.  **Not all queries can be cached.** ReadySet doesn’t yet support every SQL feature. Multiple window functions, FILTER clauses, and certain string operations will fall through to Postgres uncached. The list of supported queries is growing with every release, but if your application relies heavily on complex analytical SQL, you’ll want to audit your queries against ReadySet’s compatibility list before committing.
2.  **It’s an additional moving part.** ReadySet removes the complexity of manual cache invalidation, but it does add a new process to your infrastructure. You now have one more container to monitor, one more service that can go down, and one more thing to think about during deployments. That said, because it fails gracefully, proxying to Postgres when it can’t serve from cache, a ReadySet cache outage won’t take your application down with it.
3.  **Memory is the ceiling.** ReadySet stores cached query results in memory. If you’re caching queries that return enormous result sets, you’ll need to size your ReadySet instance accordingly. This is less of a concern for typical read-heavy API queries that return paginated results, but worth keeping in mind for large analytical workloads.
4.  **Write-heavy workloads won’t benefit much.** ReadySet shines on read-heavy workloads where the same expensive queries are fired repeatedly. If your application writes constantly and reads rarely, the cache will be invalidated so frequently that the performance benefit shrinks. Know your read/write ratio before investing in any caching layer.

### When ReadySet is the right fit

-   You have expensive, frequently repeated read queries that are slowing down your API response times
-   You’re already on Postgres and don’t want to introduce a completely separate caching technology into your stack
-   Your team has been burned by stale cache bugs and wants automatic consistency guarantees
-   You want caching without writing any caching logic in your application code
-   You’re running a read-heavy workload — dashboards, analytics endpoints, public APIs, leaderboards

### When to stick with Redis

-   You need a general-purpose key-value store beyond query caching for sessions, rate limiting, pub/sub queries, queues, leaderboards with custom scoring, etc.
-   Your queries are too complex for ReadySet to support today.
-   You’re not on Postgres or MySQL.
-   You need fine-grained control over exactly what is cached and for how long.

The truth is that **Redis** and **ReadySet** aren’t always competing for the same job. Redis is a multi-tool. ReadySet does one thing: database query caching and tries to do it better than anything else.

### Conclusion

If you’ve ever spent an afternoon debugging why your users are seeing stale data or written a cache invalidation function that you weren’t fully confident in, ReadySet is worth your attention.

It’s not fully mature yet. There are queries it can’t cache, and edge cases that will send you to the documentation. But the core idea is sound, the developer experience is genuinely refreshing, and the fact that your application needs zero code changes to adopt it is a remarkable engineering achievement.

Redis isn’t going anywhere. But for pure database query caching on Postgres, ReadySet makes a compelling case that there is a smarter way to do it. Give it a try.
