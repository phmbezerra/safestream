# SafeStream T-16A — User-facing incident reporting lab

**Status:** functional browser trial PASS (2026-11-28 Brazil local); experimental scope only.

## Scope

T-16A copies the validated T-14 VP8 lab to `web/public/t16-lab.html` and adds a
category-only report submission and reporter-only status refresh. T-14 remains unchanged.
The reporting backend is the merged T-15 API. This is **not** a moderator console.

## Prerequisites

- Node API listening at port 3101 (with matching LAN origin if using a second device).
- Go/Pion SFU at port 3002 and Vite UI at port 5173. Use the documented T-14/T-13 lab setup.
- For restart experiments with retained reports, configure BOTH `SAFESTREAM_STATE_FILE`
  and `SAFESTREAM_REPORT_STATE_FILE` with separate local paths; never put them in Git.
- Moderator queue is available only when a high-entropy `SAFESTREAM_MODERATOR_TOKEN`
  is provisioned in the Node process. No token is displayed or entered in this lab UI.

## Local test procedure (synthetic)

1. Open `http://localhost:5173/t16-lab.html` (or `?host=<trusted-LAN-IP>` on the PC).
2. Alice creates a demo session and room; she generates a one-use invite.
3. Bob creates a separate demo session and joins with the invite.
4. Bob selects `privacy` and clicks **Submit safety report**. Record whether a
   protocol appears and the initial status is `submitted`.
5. Click **Refresh report status**. It should still be `submitted` before triage.
6. If an administrator independently triages/resolves the report using an authorized
   local API client, Bob can refresh to see `triaged` then `resolved`.
7. Alice activates **EMERGENCY STOP - END ROOM** in her page. The room terminates.
   Bob's original page can still use **Refresh report status** while his demo
   session remains in memory. Do not claim a real-world safety intervention.
8. Export the optional browser evidence. Inspect that it contains only synthetic
   labels, event timing, and media counters: **no bearer token, idempotency key,
   report protocol ID, SDP, invitation, or raw media**.

## Validation

- Run `npm test -w server` and `npm run build -w web` from the repo root.
- The script that generates this page checks the extracted inline JS with
  `node --check`; this does not replace browser testing.
- Observe the HTTP response in DevTools: one `POST /api/rooms/:id/reports`
  with JSON containing only `category` and `Idempotency-Key` header.
- A retry following ambiguous network failure reuses the key in this page;
  clicking after success is disabled to avoid accidental duplicates.

## Known limitations

- The UI currently tracks one confirmed report per tab. Credentials and report
  protocol are not stored across reloads. Never store tokens in URL/localStorage.
- Reports are not anonymous to the moderator: audit contains reporter pseudonym.
- The lab does not implement member-level **leave**/**block** workflows or a
  moderator UI. They are separate M3 tasks.
- No real abuse information, minors' data, or external service accounts.
- LAN HTTP is not production-safe; use only a trusted test network.
- Browser evidence timestamps are not authoritative cross-device latency measures.
- This is not a completed M3 exit-gate measurement or production safety claim.


<!-- T16A_MANUAL_TRIAL_2026-11-29 -->
## Manual browser trial — 2026-11-28 (Brazil local) / 2026-11-29 (UTC)

**Functional disposition: PASS for the limited T-16A reporter flow in this single synthetic local trial.**
This is not a T-17 latency benchmark, proof of RTP cutoff timing, production readiness,
or evidence of automatic moderation or protection of real users.

### Method and evidence

- Two independent browser pages, synthetic publisher **Alice** and viewer **Bob**, shared the same room identifier.
- Alice published an animated synthetic canvas over WebRTC/VP8 via the Go/Pion SFU;
  Bob recorded a successful WebRTC connection and a first decoded VP8 frame.
- Bob submitted the predefined category `privacy`; the API returned **HTTP 201** with
  status `submitted` at **2026-11-29T00:45:04.654Z**.
- Bob checked status before stop at **2026-11-29T00:45:12.679Z** (`submitted`).
- Alice requested room-wide Emergency Stop at **2026-11-29T00:45:20.253Z**, recorded her local
  media tracks stopped (`tracksStopped=true`), and received server confirmation at
  **2026-11-29T00:45:20.294Z**.
- Bob's SFU signaling socket closed with code **4003** (`room membership revoked`)
  at **2026-11-29T00:45:20.369Z**.
- Bob's original browser page checked the existing report after stop at
  **2026-11-29T00:45:31.645Z**, status still **`submitted`**.
- The post-stop status confirmation followed Alice's server acknowledgment by
  approximately **11.4 s** based on browser event timestamps. This is
  a chronology observation, not an isolated network or server benchmark.
- The exported JSON contained synthetic labels, room ID, event timestamps and
  media counters but no report protocol ID, bearer tokens, retry keys, invitations,
  SDP or raw media. The visible UI shows status refreshes; the protocol ID was
  intentionally omitted from telemetry.

### Exploratory timing (one local browser trial, not performance claims)

- Bob submission HTTP-response interval: **5,9 ms**.
- Bob status refresh intervals: **3,9 ms** before
  Emergency Stop; **3,6 ms** afterward.
- Alice local capture-stop event: **32,1 ms** after click event.
- Alice server confirmation event: approximately **41,1 ms**
  after click event, measured using her own page's monotonic clock.

### Limitations and follow-up

- Bob's last media telemetry sample predates Emergency Stop. The **4003** socket
  close is observable, but this pair of exports **does not independently measure
  the final received RTP packet or decode frame after stop**. Such metrics belong
  in T-17 with a positive control, explicit sampling and failure accounting.
- A single successful trial does not establish p50/p95 or real-world reliability.
- The browser-derived JSON still carries legacy schemaVersion `t11b-browser-1`;
  T-16A event types are present and the schema label should be versioned later.
- Canvas-based media was subject to background-tab throttling; this trial is
  evaluated for **reporting UX**, not stream quality or capacity.
- Reports were retained in the running process. This experiment did not restart
  Node with persistent report storage enabled; recovery is covered separately
  by backend T-15 tests.
- The room owner triggered Emergency Stop. Independent authorized safety
  intervention against a malicious owner is not demonstrated.
- The original browser experiment still needs separate testing of unauthorized
  submissions and failure responses at the UI layer; backend negative tests
  remain the primary evidence for those properties.

**Evidence exports** (keep locally, untracked; do not commit raw JSON):
`t16a-alice-2026-11-29T00-45-43-012Z.json` and `t16a-bob-2026-11-29T00-45-46-087Z.json`.
