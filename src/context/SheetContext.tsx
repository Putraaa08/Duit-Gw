import { createContext, useCallback, useContext, useMemo, useState } from 'react';

interface SheetContextValue {
  activeSheetCount: number;
  isSheetOpen: boolean;
  acquireSheet: () => () => void;
}

const SheetContext = createContext<SheetContextValue>({
  activeSheetCount: 0,
  isSheetOpen: false,
  acquireSheet: () => () => {},
});

export function SheetProvider({ children }: { children: React.ReactNode }) {
  const [activeSheetCount, setActiveSheetCount] = useState(0);

  const acquireSheet = useCallback(() => {
    setActiveSheetCount((c) => c + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setActiveSheetCount((c) => Math.max(0, c - 1));
    };
  }, []);

  const value = useMemo(
    () => ({
      activeSheetCount,
      isSheetOpen: activeSheetCount > 0,
      acquireSheet,
    }),
    [activeSheetCount, acquireSheet]
  );

  return <SheetContext.Provider value={value}>{children}</SheetContext.Provider>;
}

export function useSheetContext() {
  return useContext(SheetContext);
}
