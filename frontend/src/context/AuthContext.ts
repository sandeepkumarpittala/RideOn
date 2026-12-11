import { createContext } from 'react';

import type {
  User,
  LoginRequest,
  RegisterRequest,
} from '../types/auth.types';

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  login: (payload: LoginRequest) => Promise<void>;

  register: (
    payload: RegisterRequest,
  ) => Promise<void>;

  logout: () => void;
}

export const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined,
  );