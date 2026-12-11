
import {
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import axios from 'axios';

import { AuthContext } from './AuthContext';

import {
  loginUser,
  registerUser,
  getCurrentUser,
} from '../services/auth.service';

import {
  getToken,
  setToken,
  removeToken,
} from '../utils/tokenStorage';

import type {
  User,
  LoginRequest,
  RegisterRequest,
} from '../types/auth.types';

interface AuthProviderProps {
  children: ReactNode;
}

export default function AuthProvider({
  children,
}: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);

  const [token, setAuthToken] = useState<string | null>(
    getToken,
  );

  const [isLoading, setIsLoading] = useState(
    () => Boolean(getToken()),
  );

  // Restore authentication when the application loads.
  useEffect(() => {
    const storedToken = getToken();

    if (!storedToken) {
      return;
    }

    let cancelled = false;

    async function restoreSession() {
      try {
        const response = await getCurrentUser(
          storedToken!,
        );

        if (!cancelled) {
          setUser(response.data.user);
          setAuthToken(storedToken);
        }
      } catch (error) {
        if (!cancelled) {
          const status = axios.isAxiosError(error)
            ? error.response?.status
            : undefined;

          // Remove invalid or inactive sessions.
          if (
            status === 401 ||
            status === 403 ||
            status === 404
          ) {
            removeToken();
            setAuthToken(null);
          }

          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  // Authenticate an existing user.
  async function login(payload: LoginRequest) {
    const response = await loginUser(payload);

    const { user, token } = response.data;

    setToken(token);
    setAuthToken(token);
    setUser(user);
  }

  // Register and authenticate a new user.
  async function register(payload: RegisterRequest) {
    const response = await registerUser(payload);

    const { user, token } = response.data;

    setToken(token);
    setAuthToken(token);
    setUser(user);
  }

  // Clear the local authentication session.
  function logout() {
    removeToken();
    setAuthToken(null);
    setUser(null);
  }

  const isAuthenticated = Boolean(user && token);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
