import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';

// Image with a calm placeholder instead of the browser's broken-image
// glyph when a photo URL is dead. The placeholder takes the exact
// classes the <img> would have, so layout never shifts.
const SafeImage = ({ src, alt = '', className = '', ...props }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const failed = failedSrc !== null && failedSrc === src;

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={alt || 'Photo unavailable'}
        className={`${className} flex items-center justify-center bg-slate-100 text-slate-400`}
      >
        <ImageOff className="h-8 w-8" aria-hidden="true" />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
      {...props}
    />
  );
};

export default SafeImage;
