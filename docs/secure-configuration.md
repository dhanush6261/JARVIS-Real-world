# Secure configuration and audit controls

- Keep `.env` local; it is excluded from Git. Never place provider keys, passwords, cookies, or tokens in dashboard settings.
- `PORT` changes the loopback listener port only. The backend remains bound to `127.0.0.1`.
- `JARVIS_AUDIT_RETENTION` keeps the newest 50-5,000 audit events; the default is 500.
- Audit metadata is redacted for secret-like keys and common bearer/API-key patterns before it is written.
- `/api/audit` is local-only and intended for the future desktop diagnostics view.
