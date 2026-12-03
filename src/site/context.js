import { createContext, useContext } from '@lsongdev/scripts/react/index.js';

export const SiteContext = createContext(null);
export const useSite = () => useContext(SiteContext);
