# Public jobs API load check

Use a disposable local Jobsclick API with synthetic listings. From the repository root, pass the local API port, request count, and concurrency.

```sh
node --experimental-strip-types tests/perf/public-jobs-load.ts 3001 100 10
```

The check sends read-only requests to `GET /jobs?limit=20` on `127.0.0.1`. It measures each successful request through JSON parsing and prints the request counts and nearest-rank p95 as JSON. A passing run requires all responses to contain a jobs array and p95 to be below 500 ms. A failed run exits with status 1. Invalid arguments exit with status 2. Each request times out after five seconds.

Record the app revision, fixture size, runtime, machine resources, concurrency, and emitted JSON with the results. PRD §7 launch evidence also requires representative journeys, target concurrency, and 4G public page measurements.
