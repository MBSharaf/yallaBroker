import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { FreshQueryClient } from '../session/FreshQueryClient';

function Elsewhere() {
  const { pathname, search } = useLocation();
  return <p>{`Went to ${pathname}${search}`}</p>;
}

interface RenderOptions {
  /** The route pattern of the screen. Any other address shows "Went to …". */
  path?: string;
  at?: string;
}

/** Renders a screen with everything that the app wraps around it. */
export function renderApp(screen: ReactNode, { path = '/', at = path }: RenderOptions = {}) {
  const queryClient = new FreshQueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[at]}>
            <Routes>
              <Route path={path} element={screen} />
              <Route path="*" element={<Elsewhere />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}
