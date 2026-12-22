import { defineConfig } from 'vitest/config';

// `npx vitest run` here runs every package with that package's own settings. The mobile app uses Jest.
export default defineConfig({ test: { projects: ['apps/web', 'packages/*'] } });
