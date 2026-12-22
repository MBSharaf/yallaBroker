import { QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary, LocaleProvider, ThemeProvider, ToastProvider } from '@yallabroker/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createHashRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import './index.css';
import { routes } from './routes';
import { FreshQueryClient } from './session/FreshQueryClient';
import { configureWebApi } from './session/transport';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Missing #root element');
const rootContainer = rootEl;

const isGithubDemo = import.meta.env.VITE_GITHUB_DEMO === 'true';
const queryClient = new FreshQueryClient({ defaultOptions: { queries: { retry: isGithubDemo ? 0 : 1 } } });
const router = isGithubDemo ? createHashRouter(routes) : createBrowserRouter(routes);

// A session that cannot be renewed ends on the sign-in form, with no company data left in memory.
configureWebApi(() => {
  const { pathname } = router.state.location;
  if (/^\/(admin|portal|application|account)/.test(pathname)) {
    queryClient.clear();
    void router.navigate(`/sign-in?next=${encodeURIComponent(pathname)}`);
    return;
  }
  // A visitor on a public page has no session either. Keep what that page is still loading.
  queryClient.getMutationCache().clear();
  queryClient.removeQueries({ type: 'inactive' });
});

async function mount() {
  let DemoBarComponent: (typeof import('./demo/DemoBar'))['DemoBar'] | undefined;
  if (isGithubDemo) {
    const [{ installDemoBackend }, { DemoBar }] = await Promise.all([
      import('./demo/installDemoBackend'),
      import('./demo/DemoBar'),
    ]);
    installDemoBackend();
    DemoBarComponent = DemoBar;
  }

  createRoot(rootContainer).render(
    <StrictMode>
      <ErrorBoundary homeHref="/">
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <LocaleProvider>
              <ToastProvider>
                {DemoBarComponent && <DemoBarComponent onNavigate={(path) => void router.navigate(path)} />}
                <RouterProvider router={router} />
              </ToastProvider>
            </LocaleProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

void mount();
