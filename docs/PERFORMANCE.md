# Performance measurements

16 December 2026. These are local lab samples. There are no field Core Web Vitals, production traffic measurements or guarantees.

## Browser measurements

Windows, Intel Core i5-11400H 2.70 GHz, 12 logical processors, about 7.7 GiB RAM, Node 24.14, Next.js 16.5.1 production build, local PostgreSQL 18, loopback in-memory S3 transport, headless Microsoft Edge and Lighthouse 13.8.0. One synthetic signed-in creator/admin, one public featured podcast, one episode with a ten-second MP3, 12 initial categories. A Studio API-context GET verifies access before auditing. The six navigations run serially in one fresh browser profile per pass with storage reset disabled for login. First page starts with a cold browser asset cache, later pages reuse assets. The final run uses restricted runtime grants. The baseline used the preceding Phase 10 build and the test owner.

Reproduce with `npm run test:isolated -- measure` after building. The harness invokes [Lighthouse](https://github.com/GoogleChrome/lighthouse/blob/main/package.json) through npm exec without adding an application dependency. Simulated mobile 412 × 823, DPR 1.75, RTT 150 ms, throughput 1,638.4 Kbps, CPU slowdown 4×. One sample per route per build. Values below are baseline → final. Byte counts are total page transfer, including HTML, artwork and scripts.

| Route | Performance | Accessibility | LCP ms | CLS | Total blocking ms | Bytes |
| --- | --- | --- | --- | --- | --- | --- |
| Home | 60 → 98 | 100 → 100 | 1976 → 2375 | 0 → .00095 | 10372 → 42 | 484821 → 505814 |
| Explore | 98 → 100 | 100 → 100 | 1214 → 1215 | .00164 → .00164 | 164 → 91 | 96890 → 111041 |
| Search for မန် | 100 → 99 | 100 → 100 | 743 → 763 | .00268 → .00268 | 84 → 117 | 92125 → 115772 |
| Podcast | 98 → 99 | 100 → 100 | 1216 → 1232 | .00266 → .00266 | 167 → 126 | 94763 → 122719 |
| Episode | 100 → 100 | 100 → 100 | 1213 → 1214 | .00004 → .00004 | 66 → 72 | 96078 → 110502 |
| Creator Studio | 98 → 100 | 100 → 100 | 761 → 932 | .01094 → .01094 | 165 → 49 | 262887 → 249229 |

All six final samples met the initial 90 score, 2.5 s LCP and 0.1 CLS goals. The first baseline home run had unusually high blocking time. Single samples cannot attribute changes to individual fixes. Compared with Phase 10, transfer grew on five routes, Studio transferred fewer bytes and home LCP was close to the target. An intermediate Phase 11 pass, before separating validation schemas from client form options, scored 93–100 for performance, with 567324 bytes on home and 280040 on Studio. The final pass transferred 61510 fewer bytes on home and 30811 fewer on Studio than that intermediate pass. Investigate repeat cold runs and script/asset breakdown on a larger catalog before optimizing further. The baseline accessible name audit flagged compact likes despite the rounded score of 100. All six final reports had zero failed automated accessibility audits.

A separate unthrottled Playwright sample opened and dismissed the player at 390 × 820. Edge Event Timing reported 32, 32 and 32 ms for entries with interaction IDs at a 16 ms threshold. Several entries can describe one interaction. These numbers and total blocking time cannot establish field INP. Evaluate the 200 ms goal with representative real interactions and a privacy-reviewed measurement plan.

## HTTP and SQL

Node fetch measured through response body completion, loopback without network shaping. One warm-up group, then 20 groups of four concurrent guest requests per endpoint. Each returned HTTP 200. Nearest-rank p95 is sample 76 of 80 sorted observations.

| Endpoint | Baseline p95 | Final p95 |
| --- | --- | --- |
| /api/health/db | 11.73 ms | 13.77 ms |
| /api/search/suggestions?q=Mon | 23.01 ms | 10.54 ms |

Both remain below the 500 ms local goal. This load did not test sustained capacity, internet latency or provider throughput.

```powershell
$env:MEASURE_DISCOVERY = "1"
$env:MEASURE_ANALYTICS = "1"
$env:MEASURE_ADMIN = "1"
npm run test:isolated -- db
```

The integration suite uses separate rolled-back data expansions, ANALYZE and EXPLAIN ANALYZE with buffers. Three warm execution samples per query, excluding browser, downstream hydration and connection setup. Discovery inserts 1,000 shows and 10,000 episodes. Reporting inserts 5,000 synthetic sessions per episode of the 11-episode test show.

| Query | Execution range in ms |
| --- | --- |
| Ranked discovery | 14.638–15.651 |
| Suggestions | 5.133–5.244 |
| Common term | 28.739–30.472 |
| Recent activity | 0.075–0.125 |
| Platform report | 112.201–133.692 |
| Creator overview | 281.469–289.891 |
| Single episode | 30.535–31.524 |
| Trending | 47.151–49.558 |

The planner used podcast and episode suggestion indexes for prefix suggestions and the recent play index for activity. Broad substring matches can scan the catalog. Overview aggregations merit continued measurement as volume grows. No speculative index or schema changes. Set-based ranking and page hydration avoid a query per card. Pagination bounds result sizes. The pool allows five connections per process with 3 s connection, 5 s statement, 6 s client query and 15 s idle transaction timeouts.

## Delivery choices

Keep server-rendered pages, request-local catalog/session memoization, local fonts, reserved artwork dimensions, hero preloading and lazy secondary images. Home fetches a bounded set of recent shows and removes featured duplicates. Related episodes are bounded. Public fixture art is gone. The audio controller reuses one element and requests media on demand. R2 handles range transfers directly. No periodic renewal of healthy streams. Keep hashed static assets cacheable and permission-checked artwork, playback grants, private data and moderated content out of shared caches. Test real network stalls, low-memory phones, repeated seeks and range costs with an authorized test bucket before launch.
