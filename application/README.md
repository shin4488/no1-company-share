# no1-company-share application

This application uses Nuxt 4, Vue 3, Vuetify 4, and an Express API mounted under `/api/`. The Nuxt source is in `front/`, the API is in `server/`, and shared code is in `common/`.

## Development and checks

Use Node 24 and Yarn Classic. Run these commands from `application/`:

```bash
yarn install --frozen-lockfile
yarn dev
yarn lint
yarn test
yarn build
yarn start
```

`yarn start` loads an existing `.env` and runs the Nitro server built in `.output/`. It listens on `127.0.0.1` only, because the reverse proxy on the same host is the only client; set `NITRO_HOST` (for example `0.0.0.0` inside a container) to accept connections from other hosts. To run the real API write tests, set `NO1_TEST_DATABASE_URL` to a dedicated local PostgreSQL database whose name starts with `codex_no1_`, then run `yarn test:integration`. These tests write to that database. Do not point them at production or a shared development database.

The Firebase authentication tests use local fixtures. The service worker adds the current Firebase ID token to same-origin page navigations, and the server verifies it before the first render. The client subscribes to Firebase authentication changes only after the Nuxt app is mounted, and only the latest notification may update the store. When the signed-in user changes, the post lists reload, and a user who signs out on the bookmark or my-post page returns to home.

## Development TLS dependency

Nuxt CLI and Nitro use a locally patched listhen to replace the vulnerable node-forge dependency. Its source, integrity check, update policy and HTTPS tests are documented in [vendor/listhen/README.md](vendor/listhen/README.md). When installing with `--ignore-scripts`, run `yarn prepare:tls` before any Nuxt command.

## API access limits

The bookmark, shared-post, company search, Open Graph, user and development-user routes share a limit of 120 requests per minute per authenticated Firebase user. The limiter runs after token verification and before database access, calling the external company search API or fetching external pages. Both `/api/v1` and its `/localhost` compatibility paths share the same counter. Excess requests receive HTTP 429 and a `Retry-After` header. The in-process counter resets on restart and is not shared between replicas.

Unauthenticated shared-post reads and company searches are counted per client IP address. The API trusts `X-Forwarded-For` only on connections from loopback (Express `trust proxy` is `loopback`) and takes the rightmost address in it that is not loopback, so addresses a client writes into the header are ignored, and the whole header is ignored on connections from any other address. Two senders reach the API over loopback: the reverse proxy on the same host, and server-side rendering, which calls the API with the forwarded header of the page request plus the address that request came from, so a page view and the browser's own API calls use the same quota.

The reverse proxy must add the address it accepted the connection from. For nginx, put `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` in the `location` that proxies to the app. Without it, nginx passes the client's own `X-Forwarded-For` through unchanged: clients that send no such header share one quota, and a client that sends one chooses the quota it is counted against.

Use an ingress limiter or shared store for multiple replicas. Do not widen `trust proxy` beyond the proxy's actual addresses or derive the key from unverified headers. Authentication attempts and other endpoints need separate ingress protection.
