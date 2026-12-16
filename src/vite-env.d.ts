/// <reference types="vite/client" />

declare module 'virtual:firebase-local-config' {
  const localConfig: Record<string, string | undefined>;
  export default localConfig;
}
