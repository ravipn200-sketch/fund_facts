import React from 'react';

export function FactBotAvatar({ size = 'md', showStatus = false }) {
  const dimensions = size === 'sm' ? 'w-7 h-7' : 'w-12 h-12';

  return (
    <div className="relative shrink-0 rounded-full ring-2 ring-deep-emerald bg-soft-mint p-0.5">
      <div className={`${dimensions} rounded-full overflow-hidden`}>
        <img
          src="/factbot-avatar.jpg"
          alt="FactBot Avatar"
          className="w-full h-full object-cover scale-110"
        />
      </div>
      {showStatus && (
        <span
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-deep-emerald border-2 border-crisp-white"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
