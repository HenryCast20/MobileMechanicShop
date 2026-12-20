
import React from "react";

// Simple line icons that replace the emojis. They inherit color from CSS
// (currentColor) and are hidden from screen readers because the text
// next to them already says what they mean.
const Svg = ({ children, size = 24, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    {...rest}
  >
    {children}
  </svg>
);

export const CalendarIcon = (p) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
    <path d="M8 14h2M14 14h2M8 17h2" />
  </Svg>
);

export const CarIcon = (p) => (
  <Svg {...p}>
    <path d="M5 16l1.5-5.2A2 2 0 0 1 8.4 9.3h7.2a2 2 0 0 1 1.9 1.5L19 16" />
    <rect x="3" y="15" width="18" height="4" rx="1.5" />
    <circle cx="7.5" cy="19.5" r="1.5" />
    <circle cx="16.5" cy="19.5" r="1.5" />
  </Svg>
);

export const ReceiptIcon = (p) => (
  <Svg {...p}>
    <path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </Svg>
);

export const SunIcon = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
);

export const MoonIcon = (p) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Svg>
);

export const CloudIcon = (p) => (
  <Svg {...p}>
    <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.1 3.5 3.5 0 0 0 7 18z" />
  </Svg>
);

export const PartlyCloudyIcon = (p) => (
  <Svg {...p}>
    <path d="M8 3.5v1.5M3.5 8H5M4.8 4.8l1 1M11.2 4.8l-1 1" />
    <path d="M10.3 7.8A3.5 3.5 0 0 0 5 9.5" />
    <path d="M9 20h8a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.4 1A3 3 0 0 0 9 20z" />
  </Svg>
);

export const RainIcon = (p) => (
  <Svg {...p}>
    <path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 8.1 3.5 3.5 0 0 0 7 15z" />
    <path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" />
  </Svg>
);

export const SnowIcon = (p) => (
  <Svg {...p}>
    <path d="M7 14h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 7.1 3.5 3.5 0 0 0 7 14z" />
    <path d="M8 18h.01M12 20h.01M16 18h.01M10 22h.01M14 22h.01" />
  </Svg>
);

export const FogIcon = (p) => (
  <Svg {...p}>
    <path d="M7 13h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 6.1 3.5 3.5 0 0 0 7 13z" />
    <path d="M4 17h16M6 21h12" />
  </Svg>
);

export const StormIcon = (p) => (
  <Svg {...p}>
    <path d="M7 14h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 7.1 3.5 3.5 0 0 0 7 14z" />
    <path d="M13 14l-3 4h4l-3 4" />
  </Svg>
);

export const AlertIcon = (p) => (
  <Svg {...p}>
    <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </Svg>
);

export const CloseIcon = (p) => (
  <Svg {...p}>
    <path d="M18 6L6 18M6 6l12 12" />
  </Svg>
);
