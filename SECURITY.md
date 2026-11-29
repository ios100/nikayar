# Security

For suspected vulnerabilities, contact the maintainer privately using the contact information in the README. Do not publish real task backups, passwords, session tokens or server database files in an issue.

Version 1.0 is intended for a local Windows workspace and a controlled, self-hosted sync deployment. Remote sync requires HTTPS. Passwords are hashed with salted scrypt; session tokens are hashed server-side and held only in memory by the client.

The local SQLite database and JSON backups are plaintext. The server operator can read synchronized tasks. There is no end-to-end encryption, password recovery, multi-user project authorization or file-attachment subsystem. Protect devices and database backups using appropriate operating-system access controls.

The application exposes no arbitrary shell command to the WebView. File import/export is mediated by native dialogs. Workspace imports and sync payloads are validated, and stale writes are rejected by revision checks. The optional `NIKAYAR_E2E` debugging environment flag is for a local disposable test workspace only.
