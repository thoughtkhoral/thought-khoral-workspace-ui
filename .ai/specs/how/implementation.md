# Workspace UI implementation

Follow the [root MVP foundation implementation plan](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/how/n2n-mvp-foundation-implementation-plan.md), the [ThoughtKhoral identity migration design](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/how/thoughtkhoral-identity-migration.md), and the root governance decisions before changing this project.

Implementation begins only after the relevant task is approved. The UI renders normalized gateway events and preserves the server-enforced human approval boundary in its controls.

## Explicit room lifecycle

`RoomPage` owns an unjoined/joined state boundary. It may receive an optional
`roomId` suggestion from `window.thoughtKhoralWorkspace`, but it must not pass
that suggestion to `useRoomSocket` until the human confirms it through the
PatternFly entry control. Only that confirmation may begin `getAccessToken`,
the host's `session.authenticate` exchange, and `room.join`.

When the human chooses Leave, `RoomPage` clears its active room ID. The socket
hook closes the current socket, cancels any reconnect timer and pending
connection continuation, resets events/participants/sequence/error state, and
returns `disconnected`. The UI then renders only the room-entry state; it does
not show the old transcript as an active session. A revisit after tab close
follows the same unjoined path even when OIDC SSO can authenticate without a
password form.

The host contract is:

```ts
roomId?: string;
onEnterRoom?: (roomId: string) => void;
onLeaveRoom?: () => void;
```

These callbacks may update a non-secret room URL binding, but must not clear or
log OIDC tokens. The UI does not add `room.leave`, durable membership, kick,
history deletion, or any client-side authoritative event persistence.

The room-entry regression test must distinguish the synchronous explicit-entry
callback from the asynchronous authenticated socket setup. It must verify that
neither occurs before confirmation, that confirmation supplies the selected
room ID to the callback, and that the resulting socket sends `room.join` for
that ID. The focused test isolates the lazy chat view, whose production path is
covered by the static-preview smoke check below, and synchronizes React updates
and token resolution rather than depending on a short wall-clock wait that can
expire under parallel load.

## Mention-aware chat composition

The joined composer derives canonical mention options from the known roster:
normalize display names to lowercase ASCII hyphenated tokens, reserve
`allhumans` and `allagents` for aliases, and add deterministic participant-ID
suffixes for duplicate or reserved names. Autocomplete inserts the whole
token. Only complete, syntactically bounded `@token` occurrences become typed
targets; email-like text and unfinished tokens do not. The UI deduplicates
repeated tokens and blocks Send for unknown or stale tokens, more than 50
unique targets, or mentioned-only delivery without a target. It then sends
`chat.send` with typed `mentions` and
the chosen `delivery`. It renders persisted mentions and targeted labels as
accessible text, without interpreting message text as HTML. The gateway is
authoritative for the final roster check and audience under the root
[message delivery design](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/how/message-mentions-and-delivery.md).

## Human slash-decisions workflow

Per root [decision 008](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/decisions/008-slash-decisions-and-facilitator-boundary.md),
the joined human composer consumes the exact `/decisions` command locally and
opens Create, Update, Delete, and Cancel controls. Create may submit an empty
`sourceEventIds` list; Update selects a draft; Delete selects an existing
decision and requires confirmation. The UI sends the corresponding governed
RPC only for an explicit human action. It correlates the request ID with the
normalized persisted event before posting one room-wide result message;
Cancel, failed requests, and the command itself produce no chat message. The
gateway alone enforces authorization, physical deletion, immutable audit
history, and active-context transitions. Messages beginning with `Decision:`
remain ordinary chat and are not a UI proposal shortcut.

## Agent task projection

The authenticated browser adapter offers `n2n.room.v2` and
`n2n.room.v1` before sending `session.authenticate`. If an older gateway
cannot select a protocol during the upgrade, the adapter retries once
without a subprotocol and uses v1 frames. The UI resumes its cursor on the
same projection and requests a fresh replay when the negotiated room
version changes. Retained requests, including `room.join`, use v1 frames.

On a negotiated v2 join the gateway supplies `skillAgents`, the
authenticated human's room-specific agent grants. The composer sends
`agent.skill.invoke` with the v2 envelope for those choices and explicitly
labels `publish-brief` as room-wide. It keeps the retained task composer
available when no v2 choices are present.

The transcript recognizes the requested, succeeded and failed events from
the [pinned room v2 release](https://github.com/thoughtkhoral/thought-khoral-contracts/releases/tag/n2n-room-v2.0.0).
It orders transcript entries by persisted sequence, groups each skill's
lifecycle at its first event, and deduplicates replay by event ID. The
delegated child shows the requesting agent, the executing agent and a link
to its parent task. Published briefs expose their event ID for later
summary requests and citations.

Per root [decision 006](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/decisions/006-agent-task-dispatch.md), the UI consumes additive server-produced agent-task lifecycle events. It projects one card per task in the transcript using gateway-normalized provenance, status, safe failure data, and structured action items. The UI does not dispatch or synthesize task lifecycle events; it only exposes the registered Action Items Agent through the existing participant roster and mention composer.

Root [decision 007](https://github.com/thoughtkhoral/thought-khoral/blob/main/.ai/specs/decisions/007-a2a-agent-gateway-foundation.md) adds an explicit human `agent.task.start` composer for the pinned local reference agent's `summarize-context` and `extract-action-items` skills. The UI renders only persisted `requested`, meaningful `progressed`, optional `awaiting_external_input`, and terminal task events. It shows source identifiers with results and presents a validated HTTPS handoff as a user-clicked link with instruction and expiry; it never opens an external UX, handles its sensitive form inputs, creates authoritative progress events, or invokes A2A directly. The earlier mention-triggered Action Items path remains distinct.

The accepted local [ThoughtKhoral identity decision](../decisions/002-thoughtkhoral-identity.md) renames this project to `thought-khoral-workspace-ui`. The `n2n.room.v1` wire value remains unchanged; database and persisted values are outside this identity migration.

The npm package is named `thought-khoral-workspace-ui`, and the host supplies the existing authentication and socket adapters through `window.thoughtKhoralWorkspace`. Production HTML, visible headings, and accessibility labels use ThoughtKhoral display text. The production-preview smoke check loads the built HTML and requires the ThoughtKhoral document title and workspace heading after bootstrap while continuing to exercise the emitted application entry and lazy ChatBot chunk.

## Approved implementation stack

The MVP pins exact direct dependency versions so installs are reproducible. Metadata was checked against the authoritative npm registry on 2026-09-11 before implementation. This repository's Node.js 25.5.0 satisfies every selected tool's engine range.

| Package | Version | License | Compatibility evidence |
| --- | --- | --- | --- |
| [`vite`](https://registry.npmjs.org/vite/8.3.0) | 8.3.0 | MIT | Requires Node `^20.19.0 || >=22.12.0`; Vitest 4.1 supports Vite 6-8. |
| [`@vitejs/plugin-react`](https://registry.npmjs.org/@vitejs%2fplugin-react/6.1.1) | 6.1.1 | MIT | Requires Node `^20.19.0 || >=22.12.0` and Vite `^8.0.0`. |
| [`typescript`](https://registry.npmjs.org/typescript/5.9.3) | 5.9.3 | Apache-2.0 | Requires Node `>=14.17`; used for the Vite and React source build. |
| [`react`](https://registry.npmjs.org/react/19.3.0) | 19.3.0 | MIT | Satisfies PatternFly React's React 17-19 range and ChatBot's React 18-19 range. |
| [`react-dom`](https://registry.npmjs.org/react-dom/19.3.0) | 19.3.0 | MIT | Requires React `^19.3.0`, matching the pinned React version. |
| [`@patternfly/react-core`](https://registry.npmjs.org/@patternfly%2freact-core/6.6.1) | 6.6.1 | MIT | Supports React and React DOM `^17 || ^18 || ^19`; supplies the Page, Drawer, Alert, form, and decision-card controls. |
| [`@patternfly/chatbot`](https://registry.npmjs.org/@patternfly%2fchatbot/6.7.1) | 6.7.1 | MIT | Supports React and React DOM `^18 || ^19` and depends on PatternFly `^6.6.0`; supplies the normalized-event chat stream. |
| [`monaco-editor`](https://registry.npmjs.org/monaco-editor/0.54.0) | 0.54.0 | MIT | Required ChatBot peer; exactly matches the minimum in ChatBot's pre-1.0 `^0.54.0` range. |
| [`@monaco-editor/react`](https://registry.npmjs.org/@monaco-editor%2freact/4.7.0) | 4.7.0 | MIT | Required ChatBot peer; accepts React 16.8-19 and Monaco `>=0.25.0 <1`. |
| [`dompurify`](https://registry.npmjs.org/dompurify/3.4.13) | 3.4.13 | MPL-2.0 OR Apache-2.0 | Security override for Monaco's exact vulnerable transitive 3.1.7 dependency; it preserves DOMPurify's public 3.x API. |
| [`vitest`](https://registry.npmjs.org/vitest/4.1.11) | 4.1.11 | MIT | Requires Node `^20 || ^22 || >=24` and supports Vite 6, 7, or 8. This patch includes the redirect-mock path-traversal fix identified during dependency audit. |
| [`jsdom`](https://registry.npmjs.org/jsdom/27.4.0) | 27.4.0 | MIT | Requires Node `^20.19 || ^22.12 || >=24`; provides the Vitest DOM environment. Its `canvas` peer is optional. |
| [`@testing-library/react`](https://registry.npmjs.org/@testing-library%2freact/16.3.3) | 16.3.3 | MIT | Supports React and React DOM 18 or 19 and Testing Library DOM `^10`. |
| [`@testing-library/dom`](https://registry.npmjs.org/@testing-library%2fdom/10.4.1) | 10.4.1 | MIT | Requires Node `>=18`; satisfies React Testing Library and user-event. |
| [`@testing-library/user-event`](https://registry.npmjs.org/@testing-library%2fuser-event/14.6.7) | 14.6.7 | MIT | Requires Node `>=12` and Testing Library DOM `>=7.21.4`. |
| [`@types/react`](https://registry.npmjs.org/@types%2freact/19.3.0) / [`@types/react-dom`](https://registry.npmjs.org/@types%2freact-dom/19.3.0) | 19.3.0 | MIT | Type declarations match React 19.3.0; React DOM types require React types `^19.3.0`. |

PatternFly base CSS is imported before the app and ChatBot CSS is imported last, as required by their package installation guidance. Browser execution targets modern browsers supported by Vite 8 and PatternFly 6. The lockfile is the source of truth for transitive package versions and license review after installation.

## Production ChatBot module contract

The production preview must execute and render the normalized-event ChatBot stream, not merely compile it. A regression in the initial Task 5 build produced a blank page at the static preview URL and `TypeError: d is not a function` while initializing the generated `ChatStream` asset. The generated call crossed a manually configured Rolldown chunk boundary; it did not originate in room data or decision state.

The installed `@patternfly/chatbot` 6.7.1 package is authoritative for the supported API. Its `dist/dynamic/Chatbot` entry exposes the Chatbot component as the default export and `ChatbotDisplayMode` as a named runtime export, while the component-specific dynamic entries expose `ChatbotContent`, `ChatbotFooter`, `Message`, `MessageBar`, and `MessageBox` as defaults. The package's installed examples use those same dynamic imports and `ChatbotDisplayMode.embedded`. The UI will retain that supported API and let Vite manage the interdependent ChatBot and markdown module graph instead of forcing those internals into custom code-splitting groups.

A static-preview smoke check must build the application, install a `thoughtKhoralWorkspace` host bootstrap value, load the built HTML and emitted Vite application entry in a browser-like DOM, follow its lazy import, and wait for a visible ThoughtKhoral heading and `Room conversation`. A focused source component test remains useful, but it does not substitute for this entry-to-lazy-chunk production path. Together these checks guard production module initialization, product identity, and component rendering that the original source-only decision tests could not cover.

## Authenticated browser transport boundary

`RoomPage` accepts `getAccessToken` and an authenticated
`createSocket(url, accessToken)` adapter from its OIDC-enabled host. The hook
acquires a fresh token before each connection attempt and never persists, logs,
renders, or places it in a URL. Under the accepted [host contract](../what/mvp-ui.md),
the host performs `session.authenticate` as the first application exchange on
the WebSocket before exposing the authenticated socket for `room.join`.
The [platform acceptance criteria](https://github.com/thoughtkhoral/thought-khoral-platform/blob/main/.ai/specs/what/local-mvp.md)
and its implementation design govern that exchange. The passing deterministic
HTTP/WebSocket smoke is separate from the still-open Codex Task 9 rendered-browser
and opt-in packaged-stack acceptance gates.
