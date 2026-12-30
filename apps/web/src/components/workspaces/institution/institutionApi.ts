import type {
  InstitutionCmsInput,
  InstitutionInquiryLead,
  UpdateInquiryStatusInput,
} from '@indian-job-portal/validation';

export async function pollBatchStatus(batchId: string, signal?: AbortSignal) {
  const res = await fetch(`/api/bulk/batches/${encodeURIComponent(batchId)}`, { signal });
  if (!res.ok) return null;
  return res.json() as Promise<{
    status: string;
    totalRows?: number;
    validRows?: number;
    errorRows?: number;
    failureReason?: string;
  }>;
}

export interface InvitePreview {
  waveSize: number;
  channel?: 'sms' | 'email';
  costPerSmsInr: number;
  totalCostInr: number;
}

export async function previewInviteWave(batchId: string, waveSize: number, options?: {
  upTo?: boolean;
  channel?: 'sms' | 'email';
  signal?: AbortSignal;
}): Promise<InvitePreview> {
  const query = options?.upTo ? '?upTo=true' : '';
  const channel = options?.channel === 'email' ? 'email' : undefined;
  const response = await fetch(`/api/bulk/invites/preview${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId, waveSize, ...(channel ? { channel } : {}) }),
    signal: options?.signal,
  });
  if (!response.ok) throw new Error('INVITE_PREVIEW_UNAVAILABLE');
  return response.json() as Promise<InvitePreview>;
}

export async function queueInviteWave(batchId: string, preview: InvitePreview): Promise<void> {
  const isEmail = preview.channel === 'email';
  const response = await fetch('/api/bulk/invites/schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      batchId,
      waveSize: preview.waveSize,
      ...(isEmail ? { channel: 'email' } : {}),
      costPerSmsInr: isEmail ? 0 : preview.costPerSmsInr,
    }),
  });
  if (!response.ok) throw new Error('INVITE_QUEUE_UNAVAILABLE');
}

export async function fetchInstitutionCms(): Promise<InstitutionCmsInput> {
  const res = await fetch('/api/bff/profiles/institution/cms', { cache: 'no-store' });
  if (!res.ok) throw new Error('CMS_LOAD_FAILED');
  return (await res.json()) as InstitutionCmsInput;
}

export async function updateInstitutionCms(
  _apiUrl: string,
  _token: string,
  cmsData: InstitutionCmsInput,
): Promise<InstitutionCmsInput> {
  const res = await fetch('/api/bff/profiles/institution/cms', {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmsData),
  });
  if (!res.ok) throw new Error('Failed to update institution CMS content');
  return res.json() as Promise<InstitutionCmsInput>;
}

export async function fetchInstitutionInquiries(
  _apiUrl: string,
  _token: string,
): Promise<InstitutionInquiryLead[]> {
  const res = await fetch('/api/bff/profiles/institution/inquiries', {cache:'no-store'});
  if (!res.ok) throw new Error('INQUIRIES_LOAD_FAILED');
  return (await res.json()) as InstitutionInquiryLead[];
}

export async function updateInquiryStatus(
  _apiUrl: string,
  _token: string,
  inquiryId: string,
  status: UpdateInquiryStatusInput['status'],
): Promise<InstitutionInquiryLead> {
  const res = await fetch(
    `/api/bff/profiles/institution/inquiries/${encodeURIComponent(inquiryId)}/status`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status }),
    },
  );
  if (!res.ok) throw new Error('Failed to update inquiry status');
  return res.json() as Promise<InstitutionInquiryLead>;
}
