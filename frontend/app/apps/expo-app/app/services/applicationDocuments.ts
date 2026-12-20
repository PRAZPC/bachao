import { appendImage } from './registrationDraft';
import ApiClient from './api/client';

export type ApplicationDocumentRequest = {
  id: number;
  document_label: string;
  note: string;
  pending: boolean;
};

export async function uploadApplicationReplacement(requestId: number, uri: string) {
  const data = new FormData();
  await appendImage(data, 'document', uri, 'replacement');
  await ApiClient.upload(`/application-documents/${requestId}/replacement`, data, { timeoutMs: 30000, retries: 0 });
}
