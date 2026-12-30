import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "../../..");
const nodeRequire = createRequire(path.join(frontendDir, "package.json"));
const ts = nodeRequire("typescript");

const moduleCache = new Map();

function loadTs(specifier) {
  const basePath = specifier.startsWith("@/")
    ? path.join(frontendDir, specifier.slice(2))
    : path.resolve(specifier);

  const resolved = fs.existsSync(`${basePath}.ts`)
    ? `${basePath}.ts`
    : fs.existsSync(basePath)
      ? basePath
      : `${basePath}.tsx`;

  if (moduleCache.has(resolved)) {
    return moduleCache.get(resolved).exports;
  }

  const source = fs.readFileSync(resolved, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: resolved,
  }).outputText;

  const mod = { exports: {} };
  moduleCache.set(resolved, mod);

  const localRequire = (id) => {
    if (id.startsWith("@/")) return loadTs(id);
    if (id.startsWith(".")) return loadTs(path.resolve(path.dirname(resolved), id));
    return nodeRequire(id);
  };

  const fn = new Function(
    "exports",
    "require",
    "module",
    "__filename",
    "__dirname",
    transpiled
  );
  fn(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
  return mod.exports;
}

const { searchGitHub } = loadTs("@/lib/research/connectors/github");
const { searchResearchPapers } = loadTs("@/lib/research/connectors/arxiv");
const { searchReddit } = loadTs("@/lib/research/connectors/reddit");
const { searchProductHunt } = loadTs("@/lib/research/connectors/product-hunt");
const { searchWeb } = loadTs("@/lib/research/connectors/web-search");
const { runResearchSearch } = loadTs("@/lib/research/orchestrator");
const { validateSearchRequest } = loadTs("@/lib/research/validate-search-request");
const { deduplicateSources, sanitizeHttpUrl } = loadTs("@/lib/research/http");

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function textResponse(body, status = 200, headers = {}) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "application/xml", ...headers },
  });
}

test("GitHub connector: parses repositories and handles duplicates / invalid URLs", async () => {
  const mockFetch = async (url, init) => {
    assert.ok(url.startsWith("https://api.github.com/search/repositories"));
    assert.equal(init.headers.Authorization, "Bearer test-token");
    return jsonResponse({
      total_count: 2,
      items: [
        {
          name: "study-planner",
          full_name: "acme/study-planner",
          html_url: "https://github.com/acme/study-planner",
          description: "AI study planner for students",
          language: "TypeScript",
          stargazers_count: 420,
          forks_count: 55,
          topics: ["ai", "education"],
          updated_at: "2026-10-01T10:00:00Z",
          archived: false,
          license: { spdx_id: "MIT" },
        },
        {
          name: "study-planner-dup",
          full_name: "acme/study-planner",
          html_url: "https://github.com/acme/study-planner/?utm_source=test#readme",
          description: "Duplicate URL should be removed",
          stargazers_count: 10,
        },
        {
          name: "bad-url",
          full_name: "evil/bad-url",
          html_url: "javascript:alert(1)",
        },
      ],
    });
  };

  const result = await searchGitHub("AI study planner", {
    limit: 5,
    fetchImpl: mockFetch,
    env: { GITHUB_TOKEN: "test-token" },
  });

  assert.equal(result.status, "ok");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sourceType, "github");
  assert.equal(result.items[0].title, "acme/study-planner");
  assert.equal(result.items[0].metadata.stars, 420);
  assert.deepEqual(result.items[0].metadata.languages, ["TypeScript"]);
  assert.deepEqual(result.items[0].metadata.topics, ["ai", "education"]);
  assert.equal(result.items[0].metadata.license, "MIT");
});

test("GitHub connector: handles rate limiting (403 with remaining=0)", async () => {
  const mockFetch = async () =>
    jsonResponse(
      { message: "API rate limit exceeded" },
      403,
      { "x-ratelimit-remaining": "0", "retry-after": "60" }
    );

  const result = await searchGitHub("ai planner", {
    fetchImpl: mockFetch,
    env: {},
  });

  assert.equal(result.status, "rate_limited");
  assert.equal(result.error.code, "RATE_LIMITED");
  assert.equal(result.error.retryAfterSeconds, 60);
  assert.deepEqual(result.items, []);
});

test("GitHub connector: handles malformed JSON", async () => {
  const mockFetch = async () =>
    new Response("{not-json", { status: 200 });

  const result = await searchGitHub("ai planner", {
    fetchImpl: mockFetch,
    env: {},
  });

  assert.equal(result.status, "error");
  assert.equal(result.error.code, "INVALID_RESPONSE");
});

test("arXiv connector: parses valid Atom XML feed", async () => {
  const atomXml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/" xmlns:arxiv="http://arxiv.org/schemas/atom">
    <opensearch:totalResults>1</opensearch:totalResults>
    <entry>
      <id>http://arxiv.org/abs/2601.01234v1</id>
      <updated>2026-01-12T00:00:00Z</updated>
      <published>2026-01-10T00:00:00Z</published>
      <title>Adaptive Multi-Agent Planning &amp; Scheduling</title>
      <summary>We propose an adaptive planning framework for students.</summary>
      <author><name>Ada Lovelace</name></author>
      <author><name>Alan Turing</name></author>
      <link rel="alternate" type="text/html" href="http://arxiv.org/abs/2601.01234v1"/>
      <arxiv:primary_category term="cs.AI"/>
      <category term="cs.LG"/>
    </entry>
  </feed>`;

  const result = await searchResearchPapers("multi-agent planning", {
    limit: 5,
    fetchImpl: async () => textResponse(atomXml),
  });

  assert.equal(result.status, "ok");
  assert.equal(result.totalAvailable, 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sourceType, "research_paper");
  assert.equal(result.items[0].title, "Adaptive Multi-Agent Planning & Scheduling");
  assert.equal(result.items[0].url, "https://arxiv.org/abs/2601.01234v1");
  assert.deepEqual(result.items[0].metadata.authors, ["Ada Lovelace", "Alan Turing"]);
  assert.deepEqual(result.items[0].metadata.categories, ["cs.AI", "cs.LG"]);
});

test("arXiv connector: handles empty feed and invalid XML", async () => {
  const emptyFeed = `<feed xmlns="http://www.w3.org/2005/Atom"></feed>`;
  const emptyRes = await searchResearchPapers("obscure", {
    fetchImpl: async () => textResponse(emptyFeed),
  });
  assert.equal(emptyRes.status, "ok");
  assert.equal(emptyRes.items.length, 0);

  const badRes = await searchResearchPapers("obscure", {
    fetchImpl: async () => textResponse("<html>not a feed</html>"),
  });
  assert.equal(badRes.status, "error");
  assert.equal(badRes.error.code, "INVALID_RESPONSE");
});

test("Reddit connector: returns not_configured when credentials are missing", async () => {
  const result = await searchReddit("study planner", { env: {} });
  assert.equal(result.status, "not_configured");
  assert.equal(result.error.code, "MISSING_CREDENTIALS");
  assert.deepEqual(result.items, []);
});

test("Reddit connector: authenticates via OAuth2 and normalizes posts", async () => {
  let callIndex = 0;
  const mockFetch = async (url) => {
    callIndex += 1;
    if (callIndex === 1) {
      assert.equal(url, "https://www.reddit.com/api/v1/access_token");
      return jsonResponse({ access_token: "mock-reddit-token", expires_in: 3600 });
    }
    assert.ok(url.startsWith("https://oauth.reddit.com/search"));
    return jsonResponse({
      data: {
        children: [
          {
            data: {
              title: "Best study planner apps for CS students?",
              permalink: "/r/college/comments/abc123/best_study_planner/",
              subreddit: "college",
              selftext: "Looking for something better than spreadsheets.",
              score: 88,
              num_comments: 24,
              created_utc: 1760000000,
              over_18: false,
            },
          },
          {
            data: {
              title: "NSFW skipped",
              permalink: "/r/test/comments/xyz/nsfw/",
              over_18: true,
            },
          },
        ],
      },
    });
  };

  const result = await searchReddit("study planner", {
    limit: 5,
    fetchImpl: mockFetch,
    env: {
      REDDIT_CLIENT_ID: "id",
      REDDIT_CLIENT_SECRET: "secret",
      REDDIT_USER_AGENT: "AI-VentureLab/0.1 (test)",
    },
  });

  assert.equal(result.status, "ok");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sourceType, "reddit");
  assert.equal(result.items[0].metadata.subreddit, "college");
  assert.equal(result.items[0].metadata.score, 88);
  assert.equal(result.items[0].url, "https://www.reddit.com/r/college/comments/abc123/best_study_planner/");
});

test("Product Hunt connector: returns not_configured when token is missing", async () => {
  const result = await searchProductHunt("study planner", { env: {} });
  assert.equal(result.status, "not_configured");
  assert.equal(result.error.code, "MISSING_CREDENTIALS");
});

test("Product Hunt connector: filters GraphQL posts by keyword when configured", async () => {
  const mockFetch = async (url, init) => {
    assert.equal(url, "https://api.producthunt.com/v2/api/graphql");
    assert.equal(init.headers.Authorization, "Bearer ph-token");
    return jsonResponse({
      data: {
        posts: {
          edges: [
            {
              node: {
                id: "1",
                name: "StudyFlow AI",
                tagline: "Smart study planner for university exams",
                description: "Organizes coursework automatically.",
                url: "https://www.producthunt.com/posts/studyflow-ai",
                website: "https://studyflow.example.com",
                votesCount: 312,
                createdAt: "2026-09-01T08:00:00Z",
                featuredAt: "2026-09-02T08:00:00Z",
                topics: { edges: [{ node: { name: "Education", slug: "education" } }] },
              },
            },
            {
              node: {
                id: "2",
                name: "Unrelated BBQ App",
                tagline: "Grill timers",
                url: "https://www.producthunt.com/posts/bbq-app",
                votesCount: 500,
              },
            },
          ],
        },
      },
    });
  };

  const result = await searchProductHunt("study planner", {
    fetchImpl: mockFetch,
    env: { PRODUCT_HUNT_API_TOKEN: "ph-token" },
  });

  assert.equal(result.status, "ok");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, "StudyFlow AI");
  assert.equal(result.items[0].metadata.votesCount, 312);
  assert.deepEqual(result.items[0].metadata.topics, ["Education"]);
});

test("Web search connector: supports not_configured, Tavily, and Google Custom Search", async () => {
  const unconfigured = await searchWeb("study planner", { env: {} });
  assert.equal(unconfigured.status, "not_configured");

  const tavilyRes = await searchWeb("study planner", {
    env: { TAVILY_API_KEY: "tavily-test" },
    fetchImpl: async () =>
      jsonResponse({
        results: [
          {
            title: "Top Study Planners",
            url: "https://www.example.com/study-planners",
            content: "Comparison of modern study planners.",
            published_date: "2026-08-15",
            score: 0.92,
          },
        ],
      }),
  });
  assert.equal(tavilyRes.status, "ok");
  assert.equal(tavilyRes.provider, "tavily_search_api");
  assert.equal(tavilyRes.items[0].metadata.domain, "example.com");

  const googleRes = await searchWeb("study planner", {
    env: {
      GOOGLE_SEARCH_API_KEY: "g-key",
      GOOGLE_SEARCH_ENGINE_ID: "g-cx",
    },
    fetchImpl: async () =>
      jsonResponse({
        searchInformation: { totalResults: "42" },
        items: [
          {
            title: "Google Result",
            link: "https://docs.example.org/planner",
            snippet: "A guide to planning.",
            displayLink: "docs.example.org",
          },
        ],
      }),
  });
  assert.equal(googleRes.status, "ok");
  assert.equal(googleRes.provider, "google_custom_search_api");
  assert.equal(googleRes.totalAvailable, 42);
  assert.equal(googleRes.items[0].metadata.domain, "docs.example.org");
});

test("Network timeout is handled cleanly", async () => {
  const hangingFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "TimeoutError"));
      });
    });

  const result = await searchGitHub("slow query", {
    timeoutMs: 25,
    fetchImpl: hangingFetch,
    env: {},
  });

  assert.equal(result.status, "timeout");
  assert.equal(result.error.code, "TIMEOUT");
});

test("Orchestrator preserves successful sources on partial failure and deduplicates cross-source URLs", async () => {
  const response = await runResearchSearch(
    {
      query: "AI study planner",
      sources: ["github", "research_paper", "reddit", "product_hunt"],
      limitPerSource: 5,
    },
    {
      connectors: {
        github: async () => ({
          source: "github",
          status: "ok",
          provider: "mock",
          durationMs: 5,
          queryUsed: "AI study planner",
          items: [
            {
              sourceType: "github",
              title: "Repo",
              url: "https://example.com/shared",
              description: "Shared item",
              publishedAt: null,
              metadata: {},
            },
          ],
        }),
        research_paper: async () => ({
          source: "research_paper",
          status: "ok",
          provider: "mock",
          durationMs: 6,
          queryUsed: "AI study planner",
          items: [
            {
              sourceType: "research_paper",
              title: "Duplicate URL",
              url: "https://example.com/shared/?utm_source=x#top",
              description: null,
              publishedAt: null,
              metadata: {},
            },
          ],
        }),
        reddit: async () => ({
          source: "reddit",
          status: "not_configured",
          provider: "mock",
          durationMs: 1,
          queryUsed: "AI study planner",
          items: [],
          error: { code: "MISSING_CREDENTIALS", message: "missing" },
        }),
        product_hunt: async () => {
          throw new Error("boom");
        },
      },
    }
  );

  assert.equal(response.partialFailure, true);
  assert.equal(response.summary.succeeded, 2);
  assert.equal(response.summary.failed, 1);
  assert.equal(response.summary.notConfigured, 1);
  assert.equal(response.summary.duplicatesRemoved, 1);
  assert.equal(response.totalResults, 1);
  assert.equal(response.resultsBySource.github.items.length, 1);
  assert.equal(response.resultsBySource.research_paper.items.length, 0);
  assert.equal(response.resultsBySource.product_hunt.status, "error");
});

test("HTTP helpers and request validation enforce constraints safely", () => {
  assert.equal(sanitizeHttpUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeHttpUrl("https://user:pass@example.com"), null);
  assert.equal(sanitizeHttpUrl("https://example.com/ok"), "https://example.com/ok");

  const dedup = deduplicateSources([
    { sourceType: "web", title: "A", url: "https://example.com/p/", description: null, publishedAt: null, metadata: {} },
    { sourceType: "web", title: "B", url: "https://EXAMPLE.COM/p?utm_medium=social#s1", description: null, publishedAt: null, metadata: {} },
  ]);
  assert.equal(dedup.items.length, 1);
  assert.equal(dedup.duplicatesRemoved, 1);

  assert.equal(validateSearchRequest({ query: "AI" }).success, true);
  assert.equal(validateSearchRequest({ query: "a" }).success, false);
  assert.equal(validateSearchRequest({ query: "AI", sources: [] }).success, false);
  assert.equal(validateSearchRequest({ query: "AI", sources: ["invalid"] }).success, false);
  assert.equal(validateSearchRequest({ query: "AI", limitPerSource: 99 }).success, false);
  assert.equal(validateSearchRequest([]).success, false);
});
