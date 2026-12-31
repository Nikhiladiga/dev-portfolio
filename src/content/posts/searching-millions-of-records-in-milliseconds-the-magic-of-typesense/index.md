---
title: "Searching Millions of Records in Milliseconds: The Magic of Typesense"
description: "Index a book catalogue in Typesense, run typo-tolerant searches with JavaScript and see how to keep the index in sync with your database."
pubDate: 2025-12-25
topics: ["Infrastructure", "Web"]
tags: ["Typesense", "Search Engines", "AWS", "Node.js"]
mediumUrl: "https://nikhiladigaz.medium.com/searching-millions-of-records-in-milliseconds-the-magic-of-typesense-540a58f36e29"
---

Have you ever wondered how apps like Amazon and Flipkart can display super-fast search results across their vast catalog of products? Let me demystify that for you!

![](./image-01.png "backdrop-light")
_Blazing fast search results 🔥_

Before we talk about Typesense, let’s take a minute to think about how a normal search query would work with a relational database like PostgreSQL.

You would typically write a query like this

```
SELECT id, name, email FROM users WHERE name LIKE '%<search_term>%'
```

In hindsight, this query may look innocent to you, but this will give you multiple problems when you scale

1.  A pattern like `name LIKE '%term%'` is **non-SARGable** (“Search ARGument ABLE”), so a regular B‑tree index on `name` cannot be used efficiently; the engine must examine most or all rows.
2.  High CPU and I/O usage from filtering millions of non-matching rows
3.  You can think about caching, but if there are concurrent queries before the cache warms up, you’ll starve your DB
4.  Limited throughput under parallel load

### What about pg\_trgm?

[pg\_trgm](https://neon.com/docs/extensions/pg_trgm) is a PostgreSQL extension that enables efficient text similarity matching and accelerates LIKE queries with leading wildcards by breaking strings into trigrams (groups of three consecutive characters).

```sql
-- Enable the extension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Create test table and data
CREATE TABLE users (name text);
INSERT INTO users (name) VALUES 
  ('John Doe'), ('Jane Smith'), ('Jon Doh'), ('Bob Johnson');

-- Create trigram index (GIN is faster for searches, GiST more balanced)
CREATE INDEX idx_users_name_trgm ON users USING gin(name gin_trgm_ops);
```

While this is a solid improvement over the previous query with %like% with seq scans, it still has limits on index size, update costs, and query times — [ref](https://stackoverflow.com/questions/44773387/search-in-300-million-addresses-with-pg-trgm)

### Search Engines for the win! 🏅

**Typesense** solves these exact pain points by using inverted indexes and vector search, delivering sub-50ms queries on millions of records — even under high concurrency — without the storage bloat or write penalties of **pg\_trgm**

**Typesense** is an open-source search engine optimized for typo-tolerant, faceted search across large datasets, indexing documents into trigrams plus full inverted indexes (word positions, frequencies) for lightning-fast lookups.

It’s an open-source alternative to [Algolia](https://www.algolia.com/) and is extremely easy to use compared to Elastic Search. Also, the library has excellent SDK support (official + community maintained) for almost all popular languages. It’s written in C++. Unlike pg\_trgm’s exhaustive trigram matching, Typesense prunes candidates early using BM25 ranking and supports prefix/wildcard natively via tries, so it’s extremely fast 🔥🚀

We can self-host our own Typesense server, or we can use Typesense Cloud, which is a paid managed service.

For this article, I’ll show you how to set up a Typesense server using Docker on your pc. This is how easy it is to create and start a Typesense server.

```bash
# Create a dummy typesense API Key env variable
export TYPESENSE_API_KEY=xyz
    
# Create a folder that will store all searchable data stored in typesense
mkdir "$(pwd)"/typesense-data

# Run typesense docker container on specified port
# Previously created folder as volumne
# Cors mode enabled (for local)
docker run -p 8108:8108 \
            -v"$(pwd)"/typesense-data:/data typesense/typesense:29.0 \
            --data-dir /data \
            --api-key=$TYPESENSE_API_KEY \
            --enable-cors
```

That’s it! One more main advantage of Typesense is that it uses JSONL (JSON Lines) primarily for bulk import/export because it’s streamable, memory-efficient, and fault-tolerant for massive datasets — each line is an independent JSON document, avoiding the memory explosion of single giant JSON arrays. This makes it highly convenient to extract data from your existing databases and load them onto Typesense.

Let’s follow the official docs and download a sample dataset

```bash
# download the zipped books dataset
curl -O https://dl.typesense.org/datasets/books.jsonl.gz

# unzip the dataset to obtain the jsonl file
gunzip books.jsonl.gz
```

Let’s also see the JavaScript SDK in action. Set up a simple NodeJS project and open it up in your favorite editor

```bash
npm init -y && npm i typesense dotenv
```

Create an index.js file with this piece of code that lets you initialise a Typesense client

```php
import Typesense from "typesense";
import dotenv from "dotenv";

dotenv.config();

// Initialize Typesense client
const client = new Typesense.Client({
  nodes: [
    {
      host: process.env.TYPESENSE_HOST,
      port: process.env.TYPESENSE_PORT,
      protocol: process.env.TYPESENSE_PROTOCOL,
    },
  ],
  apiKey: process.env.TYPESENSE_API_KEY,
  connectionTimeoutSeconds: 2,
});
```

Now, to work with Typesense, you need to create a collection. This is how you can do it.

```javascript
// Create a collection
const booksSchema = {
  name: "books",
  fields: [
    { name: "title", type: "string" },
    { name: "authors", type: "string[]", facet: true },

    { name: "publication_year", type: "int32", facet: true },
    { name: "ratings_count", type: "int32" },
    { name: "average_rating", type: "float" },
  ],
  default_sorting_field: "ratings_count",
};

async function createCollectionIfNotExists() {
  try {
    // First try to retrieve the collection
    await client.collections("books").retrieve();
    console.log("Collection already exists");
  } catch (error) {
    if (error.httpStatus === 404) {
      // Collection doesn't exist, create it
      try {
        const data = await client.collections().create(booksSchema);
        console.log("Collection created:", data);
      } catch (createError) {
        console.error("Error creating collection:", createError);
      }
    } else {
      console.error("Error checking collection:", error);
    }
  }
}

// Execute the function
createCollectionIfNotExists();
```

`facet: true` tells Typesense: “I want to use this field for filters like the sidebar filters on Amazon (by author, year, etc.).”

Now that we have the code ready, it’s time for us to take the JSONL file from earlier and load it into Typesense.

You can do it via the SDK itself, but I’ll keep it simple and use a simple curl request. Note that you can load data into Typesense only after you have created the collection.

```bash
curl "${TYPESENSE_HOST}/collections/books/documents/import" \
      -X POST \
      -H "X-TYPESENSE-API-KEY: ${TYPESENSE_API_KEY}" \
      --data-binary @books.jsonl
```

You should see a bunch of success messages if the data load is successful. That’s it! You are now ready to fire search queries on your books dataset.

```javascript
let searchParameters = {
  'q'         : 'harry potter',
  'query_by'  : 'title',
  'sort_by'   : 'ratings_count:desc'
}

client.collections('books')
  .documents()
  .search(searchParameters)
  .then(function (searchResults) {
    console.log(searchResults)
  })
```

All your filtered search results will be in a nested object called **hits**. Notice that it’s possible to do advanced stuff like sorting by ratings in descending order, etc!

```cpp
// Sample response
{
  "facet_counts": [],
  "found": 27,
  "hits": [
    {
      "highlights": [
        {
          "field": "title",
          "snippet": "<mark>Harry</mark> <mark>Potter</mark> and the Philosopher's Stone"
        }
      ],
      "document": {
        "authors": [
          "J.K. Rowling", "Mary GrandPré"
        ],
        "average_rating": 4.44,
        "id": "2",
        "image_url": "https://images.gr-assets.com/books/1474154022m/3.jpg",
        "publication_year": 1997,
        "ratings_count": 4602479,
        "title": "Harry Potter and the Philosopher's Stone"
      }
    },
    ...
  ]
}
```

Isn’t it so easy?! If you want to add new books to the collection, this is how you can do it.

```csharp
// Adding a new book to the collection
const newBook = {
  title: "The Alchemist",
  authors: ["Paulo Coelho"],
  publication_year: 1988,
  ratings_count: 1000000,
  average_rating: 4.5,
};

await client.collections("books").documents().create(newBook);
```

Similarly, updating a book is also pretty straightforward.

```javascript
// where "1" is the ID of the entry
client.collections("books").documents().update("1", { ratings_count: 1000001 });
```

Deleting a book

```javascript
// where "1" is the ID of the entry
client.collections("books").documents().delete("1");
```

This is how you can keep maintaining the latest data in your database as well as your Typesense data store.

Remember to never treat your Typesense data store like a primary database. Use your main database, like PostgreSQL as the source of truth and only use Typesense as a search engine with data that you don’t mind losing or can rebuild.

Typesense does not store all data in RAM — it’s a hybrid: inverted indexes (for search speed) live in memory, while raw documents are persisted on disk.

If you’re running this setup in production, you can also explore high availability mode, where you can run a cluster of Typesense nodes for high availability. Typesense uses the [Raft Consensus algorithm](https://raft.github.io/) to manage the cluster and recover from node failures.

In cluster mode, Typesense will automatically replicate your entire dataset to all nodes in the cluster, automatically and continuously. Read and write API calls can be sent to any nodes in the cluster — read API calls will be served by the node that receives it, write API calls are automatically forwarded to the leader of the cluster internally. Unfortunately, the load balancing part should be handled by us on the client side based on the health and availability of nodes.

![A public load balancer routes requests to three private Node.js API servers connected to PostgreSQL and a three-node Typesense cluster.](./image-02.png)
_sample prod setup for typesense_

### Performance Benchmarks

| Metric                          | Postgres `LIKE '%term%'`            | `pg_trgm` (GIN index) | **Typesense**            |
| ------------------------------- | ----------------------------------- | --------------------- | ------------------------ |
| **1M rows, single query**       | 150–500 ms (sequential scan)        | 20–100 ms             | **2–10 ms**              |
| **10M rows, complex query**     | 2–10 s (full table scan)            | 200 ms–2 s            | **5–25 ms**              |
| **100 concurrent QPS**          | 500 ms–5 s (lock & cache thrashing) | 100–500 ms            | **~11 ms avg (104 QPS)** |
| **28M books dataset**           | N/A (unusable)                      | 30 s+                 | **~28 ms avg (46 QPS)**  |
| **Index size (1M documents)**   | N/A                                 | **2–5× table size**   | **1.2–2× table size**    |
| **Import speed (1M documents)** | N/A                                 | ~100–500 rows/sec     | **10k+ docs/sec**        |

### Keeping your main database & Typesense in Sync

This is one of the main challenges that keeps engineers away from Typesense. Keeping your main database and Typesense in sync presents classic dual-system challenges: dual-writes fail when app code hits the database first, then Typesense (network blips create stale search), race conditions duplicate records on retries, and no transactions across systems mean partial failures.

-   Use CDC like Debezium to stream committed Postgres WAL changes via Kafka to Typesense webhooks (guaranteed delivery, scales to 10k+ ops/sec).
-   For simpler cases, poll with cron jobs (`COPY TO JSONL` every 5min + `action=upsert`), tracking `last_synced_at` timestamps.
-   Nightly full re-indexes catch drift using collection aliases for zero-downtime — [ref](https://typesense.org/docs/guide/supabase-full-text-search.html#step-5-1-bulk-syncing-inserts-updates-natively-in-postgresql)

### Conclusion

Typesense transforms the impossible into reality — searching millions of records in milliseconds with typo tolerance, facets, and sub-50ms latency that Postgres LIKE and pg\_trgm can only dream of.​

From naive `LIKE '%term%'` seq scans (500ms+) to trigram indexes (100ms) to Typesense inverted indexes (5ms), you've seen the progression. The Docker setup takes 60 seconds, JSONL import handles 10M docs in minutes, and the JS SDK abstracts away years of search engineering.

While Typesense may not be a silver bullet for your [problems](https://blog.cybermindworks.com/post/why-we-switched-from-typesense-to-postgres-full-text-search), it’s definitely worth a shot.
