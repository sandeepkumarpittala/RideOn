import api from './api';

interface HealthResponse {
  success: boolean;
  message: string;
  timestamp: string;
  uptime: number;
}

export async function checkApiHealth(): Promise<HealthResponse> {
  const response = await api.get<HealthResponse>('/health');

  return response.data;
}