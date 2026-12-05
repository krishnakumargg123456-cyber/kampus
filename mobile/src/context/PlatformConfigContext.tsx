import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../config/api';

export interface MobileHomepageSection {
  id: string;
  type: string;
  label: string;
  visible: boolean;
  order: number;
  heading: string;
  subheading: string;
  description: string;
  imageUrl: string;
  primaryCtaLabel: string;
  primaryCtaLink: string;
}

export interface MobilePlatformConfig {
  website?: {
    primaryColor?: string;
    navyColor?: string;
    accentColor?: string;
  };
  homepageSections?: MobileHomepageSection[];
  features?: Array<{
    id: string;
    enabled: boolean;
    visible: boolean;
    maintenanceMode: boolean;
  }>;
}

interface PlatformConfigContextValue {
  config: MobilePlatformConfig | null;
  loading: boolean;
  refreshPlatformConfig: () => Promise<void>;
}

const PlatformConfigContext = createContext<PlatformConfigContextValue | undefined>(undefined);

export const PlatformConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<MobilePlatformConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshPlatformConfig = useCallback(async () => {
    try {
      const current = await apiClient.get<MobilePlatformConfig>('/api/public/site-config');
      setConfig(current);
    } catch (error) {
      console.warn('[PlatformConfig] Unable to refresh published app configuration:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPlatformConfig();
  }, [refreshPlatformConfig]);

  return (
    <PlatformConfigContext.Provider value={{ config, loading, refreshPlatformConfig }}>
      {children}
    </PlatformConfigContext.Provider>
  );
};

export const usePlatformConfig = () => {
  const context = useContext(PlatformConfigContext);
  if (!context) {
    throw new Error('usePlatformConfig must be used within a PlatformConfigProvider');
  }
  return context;
};
