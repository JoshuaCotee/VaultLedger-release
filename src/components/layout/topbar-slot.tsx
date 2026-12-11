'use client';
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
/** The element at the right of the workspace toolbar that a page can fill. */
export const TopbarSlot = createContext<HTMLElement | null>(null);
/** Renders a page's main actions in the workspace toolbar, next to search. */
export function TopbarActions({ children }: { children: React.ReactNode }) {
  const slot = useContext(TopbarSlot);
  return slot ? createPortal(children, slot) : null;
}
