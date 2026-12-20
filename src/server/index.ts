import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { context, createServer, getServerPort, redis, reddit, EntrypointHeight } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { createOnlineService } from './online';

const app = new Hono();
const execute = createOnlineService(redis, () => ({ userId: context.userId, subredditId: context.subredditId, username: context.username }));
app.post('/api/online', async c => {
  try {
    const raw = await c.req.text();
    if (Buffer.byteLength(raw) > 210_000) return c.json({ error: 'Online request is too large.' }, 413);
    const request: unknown = JSON.parse(raw);
    if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('Invalid online request.');
    const { action, payload = {} } = request as { action?: unknown; payload?: unknown };
    if (typeof action !== 'string' || action.length > 50 || !payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid online request.');
    return c.json({ data: await execute(action, payload as Record<string, unknown>) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Online service request failed.';
    return c.json({ error: message.slice(0,240) },400);
  }
});

app.post('/internal/menu/post-create', async (c) => {
  try {
    const post = await reddit.submitCustomPost({
      title: 'Mine_Decipher — Crack the code, clear the board',
      entry: 'default',
      styles: { backgroundColor: '#090d18ff', backgroundColorDark: '#090d18ff', height: EntrypointHeight.REGULAR },
    });
    const response: UiResponse = {
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    };
    return c.json(response, 200);
  } catch (error) {
    console.error('Mine_Decipher post creation failed:', error);
    const response: UiResponse = { showToast: 'Could not create the game post' };
    return c.json(response, 400);
  }
});

serve({ fetch: app.fetch, createServer, port: getServerPort() });
