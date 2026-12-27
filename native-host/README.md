# Native companion (planned)

This directory documents the future local companion boundary. No executable host is included yet.

The companion must be separately installed and must communicate with the extension through Chrome Native Messaging. It may orchestrate an existing supported local proxy engine; it must not silently install software, elevate privileges, or change system routing without explicit user consent.

Before implementation, define:
- supported operating systems and engine integrations;
- Native Messaging host manifest and installation lifecycle;
- versioned request/response schemas;
- authentication and origin restrictions;
- connection lifecycle, diagnostics, and safe failure behavior.
