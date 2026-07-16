import * as FileSystem from 'expo-file-system/legacy';

// Canonical Storage upload helper. Callers must supply an authenticated user's
// access token — this function never falls back to the anon key as the bearer
// identity. It only performs the Storage write; it does not touch the database.

export type UploadParams = {
  bucket: string;
  path: string;
  fileUri: string;
  mimeType: string;
  accessToken: string;
  apiKey: string;
};

export type UploadResult = {
  bucket: string;
  path: string;
};

export class UploadAuthError extends Error {
  constructor(message = 'Missing authenticated session for upload.') {
    super(message);
    this.name = 'UploadAuthError';
  }
}

export class UploadFailedError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'UploadFailedError';
    this.status = status;
  }
}

export class UploadConfigError extends Error {
  constructor(message = 'Upload is not configured correctly.') {
    super(message);
    this.name = 'UploadConfigError';
  }
}

export async function uploadFileToStorage(params: UploadParams): Promise<UploadResult> {
  const { bucket, path, fileUri, mimeType, accessToken, apiKey } = params;

  if (!accessToken) {
    throw new UploadAuthError();
  }

  if (!apiKey) {
    throw new UploadConfigError();
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new UploadConfigError();
  }

  const uploadUrl = `${supabaseUrl}/storage/v1/object/${bucket}/${path}`;

  const response = await FileSystem.uploadAsync(uploadUrl, fileUri, {
    httpMethod: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: apiKey,
      'Content-Type': mimeType,
      'x-upsert': 'false',
    },
  });

  if (response.status !== 200 && response.status !== 201) {
    throw new UploadFailedError(`Storage upload failed with status ${response.status}`, response.status);
  }

  return { bucket, path };
}
