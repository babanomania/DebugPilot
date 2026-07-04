import type { Environment } from "@debugpilot/shared";

interface NetworkInformationLike {
  effectiveType?: string;
}

export function buildEnvironment(): Environment {
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return {
    ua: navigator.userAgent,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    locale: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    connection: connection?.effectiveType
  };
}
