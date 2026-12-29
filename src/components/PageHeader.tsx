import { useEffect, useState } from 'react';

interface PageHeaderProps {
  left: React.ReactNode;
  right?: React.ReactNode;
}

export function PageHeader({ left, right }: PageHeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-20 -mx-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 transition-all duration-200 ${
        scrolled ? 'glass-header-scrolled' : 'glass-header-top'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">{left}</div>
        {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
      </div>
    </header>
  );
}
