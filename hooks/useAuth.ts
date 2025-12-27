// Main authentication hooks and provider for the application
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as localDb from '../lib/localDb';
import { getStores } from '../lib/stores';
import { Store } from '../types';

// Re-export User type from localDb for convenience
export type { User } from '../lib/localDb';

interface AuthContextType {
  user: localDb.User | null;
  businessDate: string | null;
  isDayStarted: boolean;
  stores: Store[];
  loading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  setBusinessDate: (date: string) => Promise<void>;
  refreshStores: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<localDb.User | null>(null);
  const [businessDate, setBusinessDateState] = useState<string | null>(null);
  const [isDayStarted, setIsDayStarted] = useState(false);
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);

  // Load initial state
  useEffect(() => {
    loadInitialState();
  }, []);

  const loadInitialState = async () => {
    try {
      // Load stored user session
      const storedUser = await AsyncStorage.getItem('app:currentUser');
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }

      // Load business date
      const settings = await AsyncStorage.getItem('app:settings');
      if (settings) {
        const parsed = JSON.parse(settings);
        setBusinessDateState(parsed.businessDate || null);
        setIsDayStarted(parsed.isDayStarted || false);
      }

      // Load stores
      await refreshStores();
    } catch (error) {
      console.warn('Failed to load initial state:', error);
    } finally {
      setLoading(false);
    }
  };

  const refreshStores = async () => {
    try {
      const allStores = await getStores();
      setStores(allStores || []);
    } catch (error) {
      console.warn('Failed to refresh stores:', error);
      setStores([]);
    }
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const foundUser = await localDb.loginUser(email, password);
      if (foundUser) {
        setUser(foundUser);
        await AsyncStorage.setItem('app:currentUser', JSON.stringify(foundUser));
        await refreshStores();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Login error:', error);
      return false;
    }
  };

  const logout = async () => {
    setUser(null);
    setBusinessDateState(null);
    setIsDayStarted(false);
    try {
      await AsyncStorage.removeItem('app:currentUser');
    } catch (error) {
      console.warn('Failed to clear user session:', error);
    }
  };

  const setBusinessDate = async (date: string) => {
    try {
      setBusinessDateState(date);
      setIsDayStarted(true);
      
      const settings = {
        businessDate: date,
        isDayStarted: true,
      };
      await AsyncStorage.setItem('app:settings', JSON.stringify(settings));
    } catch (error) {
      console.error('Failed to set business date:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        businessDate,
        isDayStarted,
        stores,
        loading,
        login,
        logout,
        setBusinessDate,
        refreshStores,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

export function useAuthSafe() {
  const context = useContext(AuthContext);
  if (context) return context;
  
  // Fallback that keeps app running but indicates no session
  return {
    user: null,
    businessDate: null,
    isDayStarted: false,
    stores: [],
    loading: false,
    login: async () => false,
    logout: async () => {},
    setBusinessDate: async () => {},
    refreshStores: async () => {},
  };
}
