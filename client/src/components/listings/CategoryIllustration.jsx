import React, { useId } from 'react';

const Balloon = () => {
  const clipId = `balloon-${useId().replace(/:/g, '')}`;
  const shell = 'M24 3C14.5 3 8 10.1 8 18.2c0 6.1 3.8 11.4 10.1 14.1l2.2 5.2h7.4l2.2-5.2C36.2 29.6 40 24.3 40 18.2 40 10.1 33.5 3 24 3Z';

  return (
    <>
      <defs>
        <clipPath id={clipId}>
          <path d={shell} />
        </clipPath>
      </defs>
      <path d={shell} fill="#f7ad3d" stroke="#996127" strokeWidth="1.2" />
      <g clipPath={`url(#${clipId})`}>
        <path d="M24 2c-5.1 0-8.5 7.3-8.5 16.2 0 7.1 2.2 12.5 5.1 15.1h3.4V2Z" fill="#e84f45" />
        <path d="M24 2h3.4c5.1 3 8.5 8.5 8.5 16.2 0 7.1-2.2 12.5-5.1 15.1h-3.4c2.9-2.6 5.1-8 5.1-15.1C32.5 10 29.1 2.7 24 2Z" fill="#f3c64e" />
        <path d="M15.5 7.2c-4.1 2.8-6.5 6.9-6.5 11 0 6.1 3.8 11.4 10.1 14.1-2.9-2.6-5.1-8-5.1-15.1 0-4.1.6-7.5 1.5-10Z" fill="#f28b3c" />
        <path d="M13.5 10.5c2.1-3.5 5.6-5.7 8.2-6.5-2.7 4.1-4.2 9.5-4.2 15.1 0 4.5.8 8.7 2.2 12.2-3.9-2.3-6.4-7.8-6.4-13.1 0-2.8.1-5.4.2-7.7Z" fill="#ffdf73" opacity="0.9" />
      </g>
      <path d="m19 32.2 2.1 5.3m7.9-5.3-2.1 5.3M21.5 37.5h5" fill="none" stroke="#80512d" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M21 37.4h6v4h-6z" fill="#9a5d34" stroke="#70442d" strokeWidth="1" />
      <path d="M23 38.2v2.2m2-2.2v2.2" stroke="#f4cf8a" strokeWidth="0.7" />
    </>
  );
};

const Cottage = ({ roof = '#d8754e' }) => (
  <>
    <path d="M7 21.5 24 8l17 13.5v19H7z" fill="#f8e7c7" stroke="#8c5c43" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M4.5 22 24 6l19.5 16-3.4 3L24 12.9 7.9 26z" fill={roof} stroke="#8c5c43" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M20 30h8v10h-8z" fill="#8d5b41" />
    <path d="M11 27h5v5h-5zm21 0h5v5h-5z" fill="#85c8d3" stroke="#fff8e9" strokeWidth="1" />
    <path d="M22.2 35h1.2m2.8 0h1.2" stroke="#f7d897" strokeWidth="0.8" />
  </>
);

const IllustrationArt = ({ type }) => {
  switch (type) {
    case 'balloon':
      return <Balloon />;
    case 'hotel':
      return (
        <>
          <path d="M9 41V12l15-7 15 7v29z" fill="#f5eee1" stroke="#795b4b" strokeWidth="1.5" />
          <path d="M8 12 24 4l16 8-2 3-14-6-14 6z" fill="#d66a54" />
          <path d="M15 17h5v6h-5zm9 0h5v6h-5zm9 0h2v6h-2zM15 27h5v6h-5zm9 0h5v6h-5z" fill="#86c8d1" stroke="#fff" strokeWidth="1" />
          <path d="M21 34h7v7h-7z" fill="#8e6147" />
        </>
      );
    case 'pool':
      return (
        <>
          <circle cx="34" cy="12" r="6" fill="#f5c354" />
          <path d="M7 22h34l-4 18H11z" fill="#61c5d3" stroke="#25879b" strokeWidth="1.5" />
          <path d="M11 27c4-3 7 3 11 0s7 3 11 0 6 1 8 0M10 34c4-3 7 3 11 0s7 3 11 0 6 1 8 0" fill="none" stroke="#e8ffff" strokeWidth="2" strokeLinecap="round" />
          <path d="M8 20h32" stroke="#f7e6bf" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case 'beach':
    case 'palm':
      return (
        <>
          <path d="M26 41c3-10 5-18 2-27" fill="none" stroke="#9b6742" strokeWidth="3" strokeLinecap="round" />
          <path d="M28 15C17 9 10 10 7 14c8 0 13 3 19 6-7-8-10-13-8-16 5 5 9 10 12 16 0-10 2-16 6-18 0 7-1 13-5 20 8-6 13-8 17-6-6 4-11 7-18 9 11 0 17 2 19 6-8-1-14-2-22-5" fill="#4c9a65" stroke="#34744b" strokeWidth="1" strokeLinejoin="round" />
          <path d="M8 42h33" stroke="#e6c779" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'mountain':
      return (
        <>
          <path d="m4 38 14-22 8 12 7-10 12 20z" fill="#6c93a2" />
          <path d="m18 16 5 7-5-2-4 5-2-3zm15 2 4 7-4-2-3 4-2-4z" fill="#f7f3e8" />
          <path d="M19 38V29l7-6 8 6v9z" fill="#eab36d" stroke="#795a45" strokeWidth="1.2" />
          <path d="m17 30 9-8 10 8-2 2-8-6-7 6z" fill="#a95443" />
          <path d="M24 32h4v6h-4z" fill="#765443" />
        </>
      );
    case 'tree':
      return (
        <>
          <path d="M21 27h6v15h-6z" fill="#936444" />
          <path d="M24 5 13 22h6L9 33h30L29 22h6z" fill="#58a66f" stroke="#347a4d" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="17" cy="18" r="4" fill="#74bd7d" />
          <circle cx="31" cy="17" r="4" fill="#6fb879" />
        </>
      );
    case 'city':
      return (
        <>
          <path d="M6 17h12v24H6zm14-10h12v34H20zm14 15h8v19h-8z" fill="#f0d9b6" stroke="#936d52" strokeWidth="1.3" />
          <path d="M9 21h3v4H9zm0 8h3v4H9zm14-16h4v4h-4zm0 8h4v4h-4zm0 8h4v4h-4zm13-3h2v4h-2zm0 8h2v4h-2z" fill="#80c7d1" />
          <path d="M4 41h40" stroke="#8d6a53" strokeWidth="1.5" />
        </>
      );
    case 'sparkle':
      return (
        <>
          <path d="m24 4 4.3 13.7L42 22l-13.7 4.3L24 40l-4.3-13.7L6 22l13.7-4.3z" fill="#f3c34e" stroke="#c58e32" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="m39 5 1.7 4.3L45 11l-4.3 1.7L39 17l-1.7-4.3L33 11l4.3-1.7z" fill="#eb8c72" />
          <circle cx="10" cy="36" r="3" fill="#78bec8" />
        </>
      );
    case 'snow':
      return (
        <>
          <path d="M24 6v36M8.5 15l31 18M8.5 33l31-18" fill="none" stroke="#6ab8ca" strokeWidth="3" strokeLinecap="round" />
          <path d="m24 6-4 5m4-5 4 5m-4 30-4-5m4 5 4-5M8.5 15l6 .5m-6-.5 2 5.5m28.5 12.5-6-.5m6 .5-2-5.5M8.5 33l6-.5m-6 .5 2-5.5M39.5 15l-6 .5m6-.5-2 5.5" fill="none" stroke="#e5f7f9" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );
    case 'castle':
      return (
        <>
          <path d="M8 19h8v-6h5v6h6v-6h5v6h8v22H8z" fill="#e9d8bd" stroke="#80634f" strokeWidth="1.4" />
          <path d="M6 13h12v6H6zm12 0h12v6H18zm12 0h12v6H30z" fill="#bc7058" />
          <path d="M20 31a4 4 0 0 1 8 0v10h-8z" fill="#856047" />
          <path d="M12 25h4v5h-4zm20 0h4v5h-4z" fill="#82c7d2" />
        </>
      );
    case 'home':
    default:
      return <Cottage roof={type === 'villa' ? '#b76557' : '#d8754e'} />;
  }
};

const CategoryIllustration = ({ type }) => (
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 48 48"
    className="h-8 w-8 shrink-0 drop-shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105"
  >
    <IllustrationArt type={type} />
  </svg>
);

export default CategoryIllustration;
