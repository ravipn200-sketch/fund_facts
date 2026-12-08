import React from 'react';

export function Footer() {
  return (
    <footer className="bg-surface-container-lowest border-t border-outline-variant mt-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col md:flex-row items-center justify-between gap-4">
        <p className="font-body text-sm text-on-surface-variant text-center md:text-left">
          FundFacts provides factual mutual fund information sourced from the selected Groww pages.
          Not investment advice. Verify all information on the original fund page.
        </p>
        <span className="font-mono text-xs text-on-surface-variant shrink-0">
          Source: Groww
        </span>
      </div>
    </footer>
  );
}
