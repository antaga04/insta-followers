// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  // A fully static site: no server code, no API routes, no adapter.
  // Vercel (or any static host) just serves the files in dist/.
  output: 'static',
  integrations: [react()],
  devToolbar: { enabled: false },
  markdown: { syntaxHighlight: false }, // no markdown pages; avoids Shiki's inline styles
  security: {
    // Astro writes this policy into a <meta http-equiv="Content-Security-Policy">
    // tag on every page, adding hashes for its own scripts and styles.
    // `connect-src 'none'` is the important one: the browser itself refuses
    // any fetch / XHR / WebSocket / beacon from this page, so even a bug or a
    // compromised dependency could not send your data anywhere.
    csp: {
      directives: [
        "default-src 'self'",
        "connect-src 'none'",
        "img-src 'self' data:",
        "font-src 'self'",
        "form-action 'none'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-src 'none'",
        "worker-src 'none'",
        "manifest-src 'none'",
      ],
    },
  },
});
