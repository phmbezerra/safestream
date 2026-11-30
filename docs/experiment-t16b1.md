# SafeStream T-16B1 — Viewer-initiated safe leave browser trial

**Status:** one limited synthetic browser trial PASS (2026-11-30); adversarial media-cutoff timing and production safety not demonstrated.

## Goal

A viewer can leave a room without permission from its owner. The Node API removes
server membership; signaling and the legacy media gateway disconnect the viewer;
the Go/Pion SFU checks authorization independently. The owner's room and other
viewers remain available. This is not an owner-independent moderator shutdown.

## Implementation

- `POST /api/rooms/:roomId/leave` accepts an authenticated **viewer** and `{}`.
- The browser stops local transport/media before requesting server removal.
- Only HTTP 200 with matching `left=true` and `roomId` confirms server membership removal.
- After HTTP errors, write failures, timeout or network failure, the UI says
  **remote leave unconfirmed**, keeps local media stopped and does not automatically reconnect.
- Reporter-only `GET /api/reports/:id` remains available to the original reporter
  after leave. The report protocol remains in page memory only.
- The page does not collect raw media, report identifiers, invitation codes,
  session bearer tokens or SDP in exported evidence.

## Manual trial procedure (one execution completed; further tests pending)

1. Start Node API (port 3101), Go/Pion SFU (port 3002), and Vite (port 5173)
   using the existing documented local lab configuration.
2. Open `http://localhost:5173/t16b-lab.html` in separate browser contexts.
   Alice creates a room; Bob and Carol join with distinct one-use invitations.
3. Alice publishes harmless moving VP8 media. Bob and Carol confirm reception.
4. Bob submits a synthetic `privacy` report and confirms status `submitted`.
5. Bob clicks **Leave room safely**, not **Disconnect**; record HTTP response and UI status.
6. Bob checks the prior report; it must remain accessible.
7. Alice and Carol confirm continued room authorization; Bob's attempt to
   reauthorize his old room must be denied even if an old client ignores notices.
8. Export safe event metadata from Alice, Bob and Carol. Inspect all exports
   for absence of secrets, report protocol IDs, invitations, SDP and media.

## Automated checks and remaining limits

- Run `npm test -w server` (expected 60 total including four T-16B1 backend tests),
  `npm run build -w web`, `go test ./...` and `go build ./...` from `sfu`.
- Current Node tests verify non-owner self-leave, authorization denial,
  signaling/legacy gateway closure, remaining members, report access, simulated
  persistence failure and a race with Emergency Stop.
- A manual browser trial does **not** itself establish an exact RTP cutoff time,
  p50/p95, independence from client cooperation, availability during a Node outage
  or deployment security. A future T-17 experiment needs a positive control,
  explicit clock definition, failure accounting and more than one trial.
- The page holds a single report per tab in memory, as in T-16A. The viewer can
  later receive another invitation, because self-leave is not a personal block.
- T-16B2 personal blocking is not included here.
- No interactions with Discord production systems or real users.

<!-- T16B1_MANUAL_TRIAL_2026-11-30 -->
## Manual browser trial — 2026-11-30 (Brazil local)

**Disposition: PASS for the limited T-16B1 cooperative-browser flow in one synthetic local trial.**
This is not a proof of server-enforced RTP cutoff timing for an adversarial client,
a repeated reliability benchmark, or production/Discord regulatory compliance.

### Setup and observed behavior

- Alice published synthetic 640x360 VP8 canvas; Bob and Carol independently decoded VP8 frames.
- Alice and Carol exports share one room identifier (redacted in report). Bob's exported `roomId` is `null` after self-leave, so the Bob export cannot independently establish this correlation.
- Bob submitted `privacy` at `2026-11-30T18:18:42.905Z` (HTTP 201, `submitted`), then read status before leaving.
- Bob initiated safe leave at `2026-11-30T18:18:54.299Z`. Local media/transport shutdown event was logged at `2026-11-30T18:18:54.310Z`.
- API confirmed viewer leave at `2026-11-30T18:18:54.318Z` (HTTP 200; browser response interval **18.8 ms**).
- Bob refreshed the *existing* report at `2026-11-30T18:22:43.527Z` and still received status `submitted` (**6.3 ms** browser response interval).
- The post-leave report check occurred **229.2 seconds** after the leave acknowledgment.
- Carol had 34 decoded frames and 243752 bytes received just before acknowledgment (2026-11-30T18:18:54.138Z); the last captured sample (2026-11-30T18:19:26.141Z) had **353 decoded frames** and **1267152 bytes received**.
- Screenshot inspection after a room-members refresh showed **Alice (publisher)** and **Carol (viewer)** only. Bob was absent. Screenshots are separate user-provided observations, not independently replayable JSON events.
- The Bob browser showed `LOCAL MEDIA STOPPED. SERVER CONFIRMED: membership removed.` and a visible report receipt with `submitted` after leaving.

### Validated within this experiment

- Cooperative viewer self-leave with acknowledged server membership removal, without owner approval.
- Reporter-only access to a preexisting report after leave, in the *same still-open tab*.
- Continued room membership for Alice/Carol and continued decoded media for Carol.
- Preservation of existing owner stream; no room-wide Emergency Stop was invoked.

### Limits and unresolved checks

- The Bob browser closed its own SFU connection with WebSocket close code `1005`. This is not evidence that the server forcibly disconnected a non-cooperative client.
- No Bob RTP/decode samples were taken after leave, since local telemetry stopped. The final network packet and server cutoff delay were **not** measured.
- A single run with background-tab throttling cannot establish availability, high-load behavior, p50/p95, or transport-level guarantees.
- The browser did not perform an explicit old-session reauthorization attack after leaving; separate Node authorization tests provide the existing evidence.
- The test did not simulate a Node outage, persistent-state write failure in the browser, or a malicious owner deliberately interfering with server enforcement.
- Bob's `tracksStopped` field is `null`, because the viewer held no local capture track; treat this as a local transport disconnect observation rather than proof of a local capture track ending.
- The browser export retains legacy schema `t11b-browser-1`; its event set now includes T-16A/T-16B1 events and requires future schema versioning.
- T-16B2 personal blocking remains unimplemented. New authorized invitations are not intrinsically prohibited by self-leave.

**Evidence:** local exported JSON from Alice, Bob (follow-up export), Carol and user-provided browser screenshots; raw exports are intentionally not committed.
The single user-visible report protocol, invitation and session credentials are omitted from this report.
