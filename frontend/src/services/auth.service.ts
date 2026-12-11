
import api from './api';

import type {
  RegisterRequest,
  LoginRequest,
  AuthResponse,
  ProfileResponse,
} from '../types/auth.types';

export async function registerUser(
  payload: RegisterRequest,
): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>(
    '/auth/register',
    payload,
  );

  return response.data;
}

export async function loginUser(
  payload: LoginRequest,
): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>(
    '/auth/login',
    payload,
  );

  return response.data;
}

export async function getCurrentUser(
  token: string,
): Promise<ProfileResponse> {
  const response = await api.get<ProfileResponse>(
    '/auth/me',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}
