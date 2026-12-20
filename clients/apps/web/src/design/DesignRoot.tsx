import { matchRoutes, useLocation } from 'react-router';
import { DesignLayout } from './DesignLayout';
import { designScreens } from './routes';

export function DesignRoot() {
  const screen = matchRoutes(designScreens, useLocation())?.[0]?.route.element;
  return screen ? <DesignLayout>{screen}</DesignLayout> : null;
}
