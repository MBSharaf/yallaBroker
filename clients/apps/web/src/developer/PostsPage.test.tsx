import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PostStatus, PostType, type Post } from '@yallabroker/core';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, problem, startApiServer } from '../test/server';
import { PostsPage } from './PostsPage';

const server = startApiServer();
const POSTS = apiPath('/developer/posts');
const DRAFT = {
  id: 'p-1', title: 'Phase 2 opens', body: 'New units next week.', type: PostType.ProjectUpdate, status: PostStatus.Draft,
  projectId: null, projectName: null, unitId: null, unitCode: null, scheduledForUtc: null, publishedAtUtc: null,
  createdAtUtc: '2026-12-20T10:00:00Z', rowVersion: 'AA==',
} as Post;

beforeEach(() =>
  server.use(
    permissionsHandler(['posts.create', 'posts.publish', 'posts.delete']),
    http.get(apiPath('/developer/projects'), () => HttpResponse.json([])),
  ),
);

it('shows loading and then says that there are no posts', async () => {
  server.use(http.get(POSTS, async () => { await delay(30); return HttpResponse.json([]); }));
  renderApp(<PostsPage />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading…');
  expect(await screen.findByText(/No posts yet/)).toBeInTheDocument();
});

it('loads the posts after a failed try', async () => {
  server.use(http.get(POSTS, () => problem(500, 'UNEXPECTED')));
  renderApp(<PostsPage />);
  const retry = await screen.findByRole('button', { name: 'Try again' });
  server.use(http.get(POSTS, () => HttpResponse.json([DRAFT])));
  await userEvent.click(retry);
  expect(await screen.findByRole('heading', { name: 'Phase 2 opens' })).toBeInTheDocument();
});

it('publishes a draft and shows its new status', async () => {
  let post = DRAFT;
  server.use(
    http.get(POSTS, () => HttpResponse.json([post])),
    http.post(apiPath('/developer/posts/p-1/status'), async ({ request }) => {
      post = { ...post, status: ((await request.json()) as { status: number }).status };
      return HttpResponse.json(post);
    }),
  );
  renderApp(<PostsPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Publish Now' }));
  expect(await screen.findByText('Published')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Archive' })).toBeInTheDocument();
});

it('keeps the typed text when the server refuses a new post', async () => {
  let sent: unknown;
  server.use(
    http.get(POSTS, () => HttpResponse.json([])),
    http.post(POSTS, async ({ request }) => { sent = await request.json(); return problem(403, 'ACCESS_FORBIDDEN'); }),
  );
  renderApp(<PostsPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'New Post' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'New Post' }));
  await userEvent.type(dialog.getByLabelText('Headline'), 'Open day');
  await userEvent.type(dialog.getByLabelText('Content'), 'Friday at noon');
  await userEvent.click(dialog.getByRole('button', { name: 'Save' }));

  expect(await dialog.findByText('You do not have permission to do this.')).toBeInTheDocument();
  expect(dialog.getByLabelText('Headline')).toHaveValue('Open day');
  expect(sent).toMatchObject({ title: 'Open day', body: 'Friday at noon', type: PostType.ProjectUpdate, projectId: null });
});

it('hides the actions that the employee may not use', async () => {
  server.use(permissionsHandler(['posts.view']), http.get(POSTS, () => HttpResponse.json([DRAFT])));
  renderApp(<PostsPage />);
  await screen.findByRole('heading', { name: 'Phase 2 opens' });
  await waitFor(() => expect(screen.queryAllByRole('button')).toHaveLength(0));
});
