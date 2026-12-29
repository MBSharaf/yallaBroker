import { QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary, LocaleProvider, startHaptics, startPointerMotion, ThemeProvider, ToastProvider } from '@yallabroker/ui';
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

// Apple devices already have the font that ours imitate, so they use it and download nothing.
if (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent)) document.documentElement.dataset.os = 'apple';

const hasSampleData = import.meta.env.VITE_SAMPLE_DATA === 'true';
const queryClient = new FreshQueryClient({ defaultOptions: { queries: { retry: hasSampleData ? 0 : 1 } } });
const router = hasSampleData ? createHashRouter(routes) : createBrowserRouter(routes);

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
  // Without a server beside it (GitHub Pages), the app answers its own requests in the browser.
  if (hasSampleData) {
    const { installSampleServer } = await import('./sample/installSampleServer');
    installSampleServer();
  }

  createRoot(rootContainer).render(
    <StrictMode>
      <ErrorBoundary homeHref="/">
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <LocaleProvider>
              <ToastProvider>
                <RouterProvider router={router} />
              </ToastProvider>
            </LocaleProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

startPointerMotion();
startHaptics();
void mount();
