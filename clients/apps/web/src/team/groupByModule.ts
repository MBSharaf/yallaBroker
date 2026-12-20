import type { PermissionItem } from '@yallabroker/core';

export function groupByModule(catalog: PermissionItem[]) {
  const modules = new Map<string, PermissionItem[]>();
  for (const item of catalog) {
    modules.set(item.module, [...(modules.get(item.module) ?? []), item]);
  }
  return [...modules];
}
