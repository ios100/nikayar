# Self-hosted account and synchronization service

The desktop app is fully usable offline. Synchronization is an optional separate server, with one private workspace per account. This repository does not create a hosted public server or production account.

## Local run

Use Node.js 26 or newer. The server has no npm runtime dependencies; it uses built-in HTTP, SQLite and crypto APIs. It imports the shared workspace validator from `src/domain.ts`, so preserve the relative source layout when deploying.

```powershell
node sync-server/server.mjs
```

Defaults: `127.0.0.1:8787`, database `sync-server/data/sync.sqlite3`, registration enabled. The included `start-sync.cmd` uses Node from `PATH`, or the executable specified by `NIKAYAR_NODE`.

| Variable                     | Default                      | Purpose                                          |
| ---------------------------- | ---------------------------- | ------------------------------------------------ |
| `NIKAYAR_SYNC_HOST`          | `127.0.0.1`                  | Bind interface                                   |
| `NIKAYAR_SYNC_PORT`          | `8787`                       | Listen port                                      |
| `NIKAYAR_SYNC_DB`            | Server's `data/sync.sqlite3` | Database location                                |
| `NIKAYAR_ALLOW_REGISTRATION` | `true`                       | Set to `false` to close new account registration |

## Production deployment

1. Copy the source tree to your server and install a current Node.js 26+ runtime.
2. Keep the service bound to loopback. Put a reverse proxy with a valid HTTPS certificate in front of it.
3. Configure a process supervisor and a persistent database directory with access restricted to the service user.
4. Set request-size limits of at least 33 MB and proxy timeouts appropriate to your connection.
5. Back up SQLite using a consistent backup method. If copying files directly, stop the service first or include the WAL state correctly.
6. Create your account, then disable registration if the service is private.
7. Enter the same `https://...` server URL on each desktop device and sign in.

A minimal Caddy configuration, after you point your own domain to the server:

```caddyfile
sync.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

Replace the example domain with a domain you control. Certificate issuance and DNS are responsibilities of the deployment. The desktop bridge rejects plain HTTP for non-loopback addresses and does not follow redirects.

## API

All bodies and responses are JSON. Authenticated calls use `Authorization: Bearer <token>`.

| Method | Path            | Request / result                                                          |
| ------ | --------------- | ------------------------------------------------------------------------- |
| GET    | `/health`       | Service/version status                                                    |
| POST   | `/v1/register`  | `{email,password}` → email and session token                              |
| POST   | `/v1/login`     | `{email,password}` → email and session token                              |
| POST   | `/v1/logout`    | Revokes the current token                                                 |
| GET    | `/v1/workspace` | `{revision,document}`; revision 0 / null for a new account                |
| PUT    | `/v1/workspace` | `{expectedRevision,document}` → new revision, or HTTP 409 on stale writes |

Passwords must be 10–1024 characters. Emails are normalized to lowercase. Authentication attempts are rate-limited per source IP. Passwords use salted scrypt; tokens use 256 bits of randomness, are stored only as SHA-256 digests and expire after 30 days. Password reset and email verification are not implemented in version one; accounts are intended for a controlled self-hosted deployment.

The server stores `users`, `sessions`, `workspaces` and `history`. Updates are SQLite immediate transactions with expected-revision checks. It keeps approximately 50 previous remote revisions per user. Desktop accounts and task data are never mixed across users.

## Conflict behavior

The client remembers the last synchronized content signature and remote revision. A change on only one side transfers automatically. Changes on both sides produce a conflict panel. You can keep the device or server workspace; the client exports the local workspace before resolving, and the overwritten server/local snapshot is also retained in revision history.

Synchronization is whole-workspace and periodic, not a live shared-project collaboration system. Avoid editing the same workspace on two devices simultaneously when possible. A network failure leaves the local workspace usable; retry manually when connected.

No password or bearer token is included in desktop backups. The session token is kept in memory, so restarting the application requires sign-in. Local sync metadata in the WebView profile contains the account email, revision and workspace signature, but no password/token.

## Operating limits

Workspace documents are validated and size-limited. The service is intended for personal and small controlled deployments, not an exposed high-volume SaaS. It does not include billing, administrators, account deletion UI, password recovery, team sharing or end-to-end encryption. Add those as separately reviewed capabilities before offering a public service.

See `server.test.mjs` and `tests/sync-e2e.mjs` for account isolation, session revocation, conflict and two-client integration checks.
