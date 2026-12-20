import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import './index.css';
import { routes } from './routes';
import { configureWebApi } from './session/transport';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
const router = createBrowserRouter(routes);

// A session that cannot be renewed ends on the sign-in form, with no company data left in memory.
configureWebApi(() => {
  const { pathname } = router.state.location;
  queryClient.clear();
  if (/^\/(admin|portal|application|account)/.test(pathname)) {
    void router.navigate(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }
});

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>
  </StrictMode>,
);
