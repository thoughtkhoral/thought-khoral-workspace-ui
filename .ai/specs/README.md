# ThoughtKhoral workspace UI specifications

## Current applicability

The canonical UI contains the released Codex consumer and the opt-in Pi room
composer. The provider-isolated Codex browser retry passed with two fixture
humans.
[Workspace source and acceptance map](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/how/workspace-state.md)

## Controlled room v2

This review branch negotiates room v2 with v1 fallback. The composer uses
requester-scoped skill grants, and the conversation shows linked, attributed
delegation results and citations. The December 8 packaged rehearsal verified
both browser sessions. The responsive participant drawer was verified
separately in Chrome with the roster open and closed.
The [workspace UI How](how/implementation.md#agent-task-projection) describes event projection.
[Room v2 rehearsal](https://github.com/thoughtkhoral/thought-khoral-platform/blob/595fd84201a0a17b3097884db346a4406386a516/docs/room-v2-rehearsal-2026-12-08.md)

## Pi room text-turn candidate

The Pi composer uses broker admission. Admitted humans can select Pi or type
`@pi-agent`, and replies render from persisted room events. The two-human
Safari fixture used signed synthetic tokens and a loopback mock. The UI suite
passed 197 tests with one skip on candidate commit `ef7b1b1`.

The workspace requests admission for the entered room and retains drafts for
private delivery or an unavailable Pi target. The HTTP request ID survives
socket reconnects. Progress comes from the task endpoint and a shared reply
arrives through the room event stream.
[Pi room client](../../src/features/room/usePiRoomTurn.ts)

<a id="current-workspace-state--2026-11-20"></a>

## Codex workspace checkpoint — 2026-11-20

Released-v1.1 defaults consumption is implemented and reviewed at local source `29a940012adfeb796f59c5b89b00cab7a4d0df68`. It preserves historical vendors and the dependency lock; 193 tests passed with one intentional composed skip, plus TypeScript/build and pin/tamper checks. This is component evidence, not real-browser or provider acceptance.

This checkout contains the reviewed released-v1.1 implementation. The
maintainer authorized coordinated integration on 2026-11-23. Frozen component
acceptance commits remain unchanged; packaged/browser/live gates remain open.

- [How: released defaults consumption](how/released-defaults-consumption.md)

See the [root workspace authority](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/how/workspace-state.md) for exact source/release
identities, preserved source snapshots and remaining gates. Documentation-only
HEADs are not substitutions for frozen acceptance commits. Earlier dated
checkpoints retain their historical evidence; no runtime suite was rerun for
this prose refresh.

Parent requirements in the ThoughtKhoral root `.ai/specs/` apply here. This project may diverge only through an accepted local decision record that identifies the overridden parent rule and its consequences.

See the [root specification index](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/README.md).

For the coordinated Codex conversation status across all projects, see the [shared status guide](https://github.com/thoughtkhoral/thought-khoral/blob/main/docs/codex-conversation-status.md).

<a id="current-verification-scope--2026-11-19"></a>

## Historical verification scope — 2026-11-19

See the [owning current checkpoint](how/codex-room-participation.md#current-ui-verification-scope--2026-11-19) for source publication and
verification attribution. The integrated Codex candidate is pushed on `main`;
F1/defaults discovery are accepted within their composed synthetic scope.
Final-lock native Linux worker acceptance is recorded in the coordinated plan,
but Task 9 opt-in packaged room-stack, rendered-browser/Keycloak, live-provider,
v1.1 contract publication and production/release gates remain open.

The dated entries below preserve the sequence of local review, integration and
publication. Local-only/unmerged wording applies to those historical checkpoints.

## Local areas

- [Approved How: released defaults contract consumption](how/released-defaults-consumption.md) — local v1.1 release transition; historical pins preserved.

- [What: MVP workspace UI](what/mvp-ui.md)
- [What: public documentation](what/public-documentation.md)
- [How: implementation](how/implementation.md)
- [Decisions](decisions/README.md)
- [Decision 002: ThoughtKhoral project identity](decisions/002-thoughtkhoral-identity.md)

## Room lifecycle ownership

The UI owns the unjoined/joined presentation and explicit Enter/Leave
controls. The platform owns the host bootstrap and non-secret room URL binding;
the gateway remains an unchanged retained-v1 compatibility boundary with no
`room.leave` RPC. See the corresponding [platform lifecycle
specification](https://github.com/thoughtkhoral/thought-khoral-platform/blob/main/.ai/specs/what/local-mvp.md)
and [gateway specification](https://github.com/thoughtkhoral/thought-khoral-room-gateway/blob/main/.ai/specs/what/mvp-room.md).

## Approved Codex room-participation extension

- [What: codex room participation](what/codex-room-participation.md)
- [How: codex room participation](how/codex-room-participation.md)
- [Coordinated implementation plan](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/how/codex-room-conversations-implementation-plan.md)

Approved by the maintainer on 2026-10-05 under [issue 1](https://github.com/thoughtkhoral/thought-khoral-workspace-ui/issues/1).
Implementation follows the coordinated plan and its artifact/dependency gates.
Existing runtime behavior is unchanged until the relevant tasks pass verification.

Task 7 is independently reviewed and committed locally at `e4afe0562306d7996f1ed232bc7499ee64d6bc1c` on
`codex-room-conversation-ui`; the original checkout retains its prior runtime.
The [local checkpoint](how/codex-room-participation.md) records provider-free UI
verification. Opt-in activation and full-stack evidence remain Tasks 8–9.

## Task 9 synthetic verification and correction checkpoint — 2026-10-07

Local corrections and synthetic evidence are recorded in the [owning checkpoint](how/codex-room-participation.md). The approved defaults amendment and its correction for UI finding F1 are
accepted on reviewed local synthetic candidate branches. Contract publication, packaged-stack and separately authorized provider/live evidence remain pending. Original runtime is retained; local corrected branches are unmerged.

## Approved defaults-discovery amendment — 2026-10-07

The [approved design](https://github.com/thoughtkhoral/thought-khoral-codex-agent/blob/main/.ai/specs/how/default-settings-discovery-proposal.md) authorizes local defaults discovery and
independent optional controls, with verified unreleased candidate contract pins.
Implementation and synthetic verification follow the amendment plan; publication,
provider use, activation, merge and push retain their separate gates.

## Local main integration checkpoint — 2026-10-07

After explicit user authorization, the reviewed UI source at
`79e5e7310a450efea561548cd87871446c1939aa` was merged into local `main`.
Candidate and published fixture pins remain distinct; the v1.1 candidate is not
published. Verification is recorded in the owning How. Provider use, service
activation, publication, and push remain separate gates.

## POC publication checkpoint — 2026-10-07

The reviewed Codex room participation UI and defaults integration is pushed to
GitHub `main` at `0c8b599616a94d7dc73b335fb704407e15bbb9cc`. The provider-free UI
suite passed with one intentional composed-test skip. Packaged-stack and
separately authorized live verification remain open; this experimental POC is
not claimed production-ready.
