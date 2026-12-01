# JARVIS Lightweight MVP Threat Model

## Trust boundary

The MVP backend is a local-only service. It binds to `127.0.0.1` by default and rejects non-loopback requests. The dashboard is served by the same backend, so no permissive cross-origin API access is required.

## Permission matrix

| Capability | Initial policy | User approval | Audit record |
| --- | --- | --- | --- |
| Read local system status | Local-only, read-only | Not required | Optional diagnostic event |
| Read or change dashboard settings | Local-only validation | Explicit UI save action | Setting name and timestamp, never secret values |
| Write dashboard logs | Local-only and size-bounded | Implicit for dashboard events | Message source and timestamp |
| Weather request | Open-Meteo only, on demand/cache refresh | Initial configuration consent | Provider, timestamp, cache status |
| Microphone, camera, screen capture | Disabled in this task | Explicit per-session approval | Grant/revoke event |
| Browser actions, Windows automation, external communication | Not implemented in the MVP backend | Explicit action-by-action approval | Requested action, decision, result |
| Cloud AI | Disabled by default | Provider and data-scope approval | Provider, scope, result status |

## Non-negotiable rules

- Never bind a control API to a network interface without authentication and an explicit user setting.
- Never expose permissive CORS for local-control endpoints.
- Treat model, browser, voice, and automation actions as separate permission domains.
- Keep secrets out of logs and return generic upstream failure messages to the renderer.
- Enforce bounded request bodies, pagination limits, retention policies, and resource budgets.

## Follow-up controls

T03 adds redacted audit retention and secure configuration. T04/T06 move privileged operations behind Electron's context-isolated, allowlisted IPC. T11 adds explicit microphone consent and visible capture state.
