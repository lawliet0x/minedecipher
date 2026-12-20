import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig(({ command }) => ({
  // @devvit/start builds the paired Reddit client/server artifacts and
  // intentionally rejects Vite's dev command. Keep it on production builds;
  // local browser development uses the root index.html and VITE_* variables.
  plugins: command === 'build'
    ? [devvit({
      client: { build: { sourcemap: false } },
      server: { build: { sourcemap: false } },
    })]
    : [],
}));
