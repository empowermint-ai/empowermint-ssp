'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

type Kind = 'scientific' | 'financial';

function ScientificIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2.2" stroke="white" strokeWidth="1.8" />
      <rect x="8" y="6" width="8" height="3.4" rx="0.8" stroke="white" strokeWidth="1.4" />
      <path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function FinancialIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2.2" stroke="white" strokeWidth="1.8" />
      <rect x="8" y="6" width="8" height="3.4" rx="0.8" stroke="white" strokeWidth="1.4" />
      <path d="M9 12.5h6M9 15h6M9 17.5h3.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Learn > Calculator: one card per calculator. Each opens its calculator full screen. */
export default function CalculatorEntryCard({ kind }: { kind: Kind }) {
  const router = useRouter();
  const t = useTranslations();

  return (
    <button
      type="button"
      onClick={() => router.push(`/calculator?type=${kind}`)}
      className="neu-raised w-full flex items-center gap-3 rounded-neu-sm px-[12px] py-[9px] mb-[8px] text-start"
    >
      <span className="flex items-center justify-center w-[36px] h-[36px] rounded-full bg-orange flex-shrink-0">
        {kind === 'scientific' ? <ScientificIcon /> : <FinancialIcon />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-heading font-bold text-[13.5px] text-text-primary">
          {t(kind === 'scientific' ? 'calculator.sciTitle' : 'calculator.finTitle')}
        </span>
        <span className="block font-body text-[11px] text-text-muted mt-[2px] line-clamp-2">
          {t(kind === 'scientific' ? 'learn.scientificSubtitle' : 'learn.financialSubtitle')}
        </span>
      </span>
      <span className="text-text-muted flex-shrink-0">
        <svg className="rtl:-scale-x-100" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
          <path d="M1 1L7 7L1 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  );
}
