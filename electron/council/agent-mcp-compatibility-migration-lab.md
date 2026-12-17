# MCP compatibility and migration lab

## Objective

Test the actual client, server, SDK, transport, and authorization combination used by a deployment. A protocol version number alone does not prove the selected SDK implements every feature. Record exact versions and pin the source revision used by the lab.

The MCP `2026-07-28` release changed the protocol core to stateless requests, introduced multi-round-trip requests, added header-based routing and cache hints, hardened authorization, and deprecated some prior flows with a transition window. Use its migration notes and specification rather than assuming older session behavior. [MCP release notes](https://blog.modelcontextprotocol.io/posts/2026-07-28/) · [MCP specification `2026-07-28`](https://modelcontextprotocol.io/specification/2026-07-28)

## Compatibility matrix

| Client / SDK | Server / SDK | Protocol version | Transport | Auth mode | Tested features | Result |
|---|---|---|---|---|---|---|
| | | | | | discovery, tools, resources, prompts, error, cancel, approval | |

Populate a row for every supported production pairing and every migration candidate. Include test date, build hash, configuration, and test environment. Mark untested combinations as unsupported or unknown, not compatible.

## Migration test sequence

1. Pin an existing known-good client/server/SDK tuple and run its baseline suite.
2. Read the target specification and SDK migration notes; list removed, deprecated, optional, and newly required behaviors.
3. Run the same saved fixtures against the candidate tuple with egress disabled or allowlisted to mocks.
4. Check version mismatch handling, server discovery, routing headers, cache scope/expiry, authorization issuer/audience, token isolation, cancellation, and error recovery.
5. For multi-round-trip `input_required`, verify that the request pauses, approval is bound to exact parameters, and continuation happens only after the user decision.
6. Test server restart/load balancing without hidden transport session state. If the application needs state, use an explicit scoped handle and verify its tenant, expiry, and deletion.
7. Exercise the documented legacy transition path without silently downgrading trust, credentials, or policy.
8. Review traces and authoritative mock state; update the version matrix and regression set before staged deployment.

## Mandatory negative cases

- Unrecognized server identity or version.
- Missing/malformed routing headers or mismatched tool name.
- Token with wrong issuer or audience.
- Expired approval or altered parameters on continuation.
- Cached tool/resource list with stale scope or server identity.
- Retry after an ambiguous write.
- Legacy session handshake where the pinned configuration expects a stateless request.

Use `MCP-06` and `MCP-07` in the eval pack. Protocol compatibility never overrides server authorization, user consent, or least privilege.
