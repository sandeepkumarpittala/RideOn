import api from './api';

import type {
  ProfileResponse,
} from '../types/auth.types';

import type {
  UpdateProfileRequest,
  ChangePasswordRequest,
  ChangePasswordResponse,
} from '../types/user.types';

// Update authenticated user's profile
export async function updateUserProfile(
  payload: UpdateProfileRequest,
  token: string,
): Promise<ProfileResponse> {
  const response = await api.patch<ProfileResponse>(
    '/users/me',
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Change authenticated user's password
export async function changeUserPassword(
  payload: ChangePasswordRequest,
  token: string,
): Promise<ChangePasswordResponse> {
  const response =
    await api.patch<ChangePasswordResponse>(
      '/users/me/password',
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

  return response.data;
}