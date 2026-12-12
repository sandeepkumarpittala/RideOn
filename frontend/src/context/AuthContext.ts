import { createContext } from 'react';

import type {
  User,
  LoginRequest,
  RegisterRequest,
} from '../types/auth.types';

import type {
  UpdateProfileRequest,
} from '../types/user.types';

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  login: (payload: LoginRequest) => Promise<void>;

  register: (
    payload: RegisterRequest,
  ) => Promise<void>;

  updateProfile: (
    payload: UpdateProfileRequest,
  ) => Promise<User>;

  logout: () => void;
}

export const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined,
  );