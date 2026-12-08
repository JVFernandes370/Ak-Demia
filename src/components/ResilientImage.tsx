import { useState } from 'react';
import { Dumbbell } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ResilientImage({ src, alt, className = '', fallbackTitle }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`bg-gradient-to-br from-[#1B1F26] to-[#111317] flex flex-col items-center justify-center text-zinc-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Dumbbell className="w-7 h-7 text-zinc-500 mb-2" />
        {fallbackTitle ? (
          <span className="text-xs font-medium text-zinc-400 px-3 text-center">{fallbackTitle}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
