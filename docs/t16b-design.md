# SafeStream T-16B — Self-Leave and Protective Blocking

**Status:** Architecture proposal for review; not implemented or experimentally validated.
**Base:** `feat/m3-response-ux` at T-16A commit `924a889`.
**Purpose:** Demonstrate that a synthetic participant can end their own participation without relying on the room owner, then evaluate a narrowly defined user-blocking policy. No production or regulatory claims.

## 1. Threat scenarios and outcome boundaries

1. **Malicious owner:** Bob can leave Alice's room without requiring Alice's consent. Alice's room may continue for others; Bob must lose server-authorized membership and new media admission.
2. **Non-cooperative viewer:** after Bob's self-leave, a modified Bob client may keep its WebRTC PeerConnection open. The SFU must independently deny further access, with measurement caveats for buffered/in-flight RTP.
3. **API outage or write failure:** Bob's browser closes local media immediately. The UI does not claim remote exit until confirmed. Backend failure is tested separately; if room state persistence fails, in-memory authorization should still be withdrawn, and the API should return an explicit unconfirmed-persistence error.
4. **Reports:** Bob retains permission to query reports they previously submitted, because the T-15 reporter authorization is identity-based and independent of active room membership.
5. **Blocking:** A personal block is not a substitute for platform enforcement, incident escalation, or content moderation. Its initial meaning must be explicit and server-enforced; the system must not merely hide a button or video element.

## 2. Semantics — do not conflate these controls

| Action | Scope | Server membership change | Ends remote publisher's room? |
|---|---|---|---|
| Disconnect | Browser transport only | No | No |
| Self-leave | Actor's membership in one room | Yes | No |
| Owner revocation | Target viewer's membership in one room | Yes | No |
| Emergency Stop | Entire room | Room invalidated | Yes |
| Personal block | Relationship/policy scoped to actor and target | Defined by separate policy; may additionally trigger self-leave | No, absent distinct authorized intervention |
| Independent safety intervention | Authority separate from owner | Future design and evaluation | Not in T-16B |

## 3. Proposed T-16B1 — Self-leave first

- Candidate endpoint: `POST /api/rooms/:roomId/leave`, with no body and an authenticated session.
- A room **viewer** may remove only their own membership. Room ownership does not confer a veto. A publisher/owner must instead use the existing Emergency Stop; transferring room ownership is out of scope.
- The server derives the actor from the bearer token, rejects non-members, and never accepts a client-supplied `targetUserId`.
- Authoritative room membership is removed by Node; signaling and legacy media connections are closed; the Go/Pion relay continues verifying access against the Node API and closes the invalidated viewer endpoint. The latter is not instantaneous by specification; the existing SFU poll interval is an experimental parameter.
- Preserve the T-14 fail-closed startup policy. Distinguish in-memory revocation from durable persistence; return an explicit failure if the persistence operation fails, without presenting remote success as confirmed.
- UI: a `Leave room safely` button in a **new** T-16B laboratory page. Disconnect/stop local tracks before network I/O, show `remote leave confirmed` only after an affirmative response, and show `remote leave unconfirmed` on network/server errors.
- Existing T-16A, T-14, reporter status lookup, and emergency-stop behavior must remain unchanged.

### Core automated acceptance tests

1. Bob can self-leave Alice's room; Alice cannot prevent it; Carol remains authorized.
2. Bob's authenticated `GET /api/rooms/:id` and SFU re-admission are denied after self-leave; Alice/Carol retain access.
3. An outsider cannot leave anyone else's room; Bob cannot leave on another user's behalf.
4. The owner cannot accidentally use `leave` to orphan a publisher-owned room.
5. Signaling and legacy gateway close or deny Bob after self-leave, even if Bob ignores UI notifications.
6. An already submitted T-15 report remains readable by Bob after self-leave.
7. Error paths: already-left user, room stopped, persistence failure, authorization-service outage, repeated request, and concurrent Emergency Stop.
8. Verify browser local media closure even when backend cannot be reached; do not claim server completion from browser disconnect.

## 4. Proposed T-16B2 — Personal block, after self-leave validation

**Do not implement until scope and semantics are fixed.** A minimal candidate is a user-scoped deny relationship linked to the existing synthetic identity, with explicit unblock and deterministic tests of new room admission:

- Reject joining a room owned by a blocked account, and reject a blocked account joining a room owned by the blocker, if both identities are the same validated synthetic identities used in this lab.
- If the blocker and target are currently in the same room, the UI must offer or initiate safe self-leave; a passive hide/mute operation alone does not block WebRTC media.
- No claims about direct messages, global contact prevention, age assurance, or preventing re-entry under a *new* synthetic account. These are outside the current prototype.
- Specify persistence/recovery and snapshot-schema evolution before implementing durable blocks; never silently rewrite T-08C state files or lose T-14 fail-closed behavior.
- Test actor/target identity, permission boundaries, replay, duplicate block, unblock, restart, and report access. Assess how a block policy interacts with invitations and room creation.

## 5. Measurement and evidence

- For each trial, record participant roles, exact versions, synthetic scenarios, event ordering, HTTP result, signaling close code, SFU admission/closure, sampled media counters, and positive controls.
- Do **not** derive exact RTP cutoff latency from an HTTP acknowledgement or unsynchronized browser clocks.
- Reserve distributional p50/p95 and systematic fault/load trials for T-17.
- Export only synthetic and minimized telemetry. Do not commit bearer tokens, invite codes, report protocols, SDP, or raw media.

## 6. Integration and sequencing

- Keep working on `feat/m3-response-ux`; preserve untracked `safestream-t11a-diagnostics/`.
- First implement and test T-16B1 Node API/core without changing the validated T-16A page.
- Then add T-16B browser UX and conduct Alice/Bob/Carol local trial.
- Only after that validate/implement the separately defined T-16B2 blocking behavior.
- Gate each change on Node tests, frontend build, Go tests/build when media authorization changes, negative authorization tests, and written limitations.
- After T-16B, continue T-17 latency/effectiveness and T-18 M3 consolidation. No external-platform interoperability, commercial product features, or claims of legal compliance in this stage.
