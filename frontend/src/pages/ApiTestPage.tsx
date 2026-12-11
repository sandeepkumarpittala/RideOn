
import { useState } from 'react';
import axios from 'axios';

import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import { checkApiHealth } from '../services/health.service';

export default function ApiTestPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleTest() {
    setLoading(true);
    setMessage('');
    setError('');

    try {
      const response = await checkApiHealth();

      if (response.success) {
        setMessage(response.message);
      } else {
        setError('API health check failed');
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
          err.message ||
          'Unable to connect to the backend',
        );
      } else {
        setError('An unexpected error occurred');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl px-4 py-16">
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-heading">
          Ride On API Connection Test
        </h1>

        <p className="text-sm text-muted">
          Verify communication between React and Express.
        </p>

        <Button
          onClick={handleTest}
          disabled={loading}
          className="w-full"
        >
          {loading ? 'Connecting...' : 'Test API Connection'}
        </Button>

        {message && (
          <Alert variant="success">
            {message}
          </Alert>
        )}

        {error && (
          <Alert variant="error">
            {error}
          </Alert>
        )}
      </div>
    </section>
  );
}
