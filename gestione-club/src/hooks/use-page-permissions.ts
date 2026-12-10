// src/hooks/use-page-permissions.ts
//
// I permessi arrivano dal contesto applicativo caricato una volta nel
// layout (vedi lib/app-context): nessuna query qui.

"use client";

import { useMemo } from "react";

import { useOptionalAppContext } from "@/lib/app-context/client";
import { APP_MENU_ITEMS, AppMenuItem } from "@/lib/navigation/app-menu";

type UsePagePermissionsResult = {
  loading: boolean;
  tipoProfilo: string | null;
  isAdmin: boolean;
  allowedKeys: Set<string>;
  allowedMenuItems: AppMenuItem[];
  canAccess: (permissionKey: string) => boolean;
};

export function usePagePermissions(): UsePagePermissionsResult {
  const ctx = useOptionalAppContext();

  const isAdmin = ctx?.isAdmin ?? false;

  const allowedKeys = useMemo(() => {
    if (!ctx) return new Set<string>();
    if (ctx.isAdmin || ctx.permessi === null) {
      return new Set(APP_MENU_ITEMS.map((item) => item.permissionKey));
    }
    return new Set(ctx.permessi);
  }, [ctx]);

  const allowedMenuItems = useMemo(
    () =>
      isAdmin
        ? APP_MENU_ITEMS
        : APP_MENU_ITEMS.filter((item) => allowedKeys.has(item.permissionKey)),
    [allowedKeys, isAdmin]
  );

  return {
    loading: false,
    tipoProfilo: ctx?.profilo.tipoProfilo ?? null,
    isAdmin,
    allowedKeys,
    allowedMenuItems,
    canAccess: (key: string) => isAdmin || allowedKeys.has(key),
  };
}
