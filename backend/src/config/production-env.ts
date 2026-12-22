export function validateProductionEnvironment(): void {
  if (process.env.NODE_ENV !== 'production') {
    return;
  }

  const secret = process.env.JWT_SECRET;

  if (!secret || secret.trim().length < 64) {
    throw new Error(
      'Production JWT_SECRET must contain at least 64 characters',
    );
  }

  if (!process.env.MONGODB_URI) {
    throw new Error(
      'Production MONGODB_URI is required',
    );
  }

  const clientUrl = process.env.CLIENT_URL;

  if (!clientUrl) {
    throw new Error(
      'Production CLIENT_URL is required',
    );
  }

  let url: URL;

  try {
    url = new URL(clientUrl);
  } catch {
    throw new Error(
      'Production CLIENT_URL is invalid',
    );
  }

  if (
    url.protocol !== 'https:' ||
    url.origin !== clientUrl ||
    url.username ||
    url.password
  ) {
    throw new Error(
      'Production CLIENT_URL must be an exact HTTPS origin without a trailing slash',
    );
  }

  console.log(
    'Production environment validation passed',
  );
}
