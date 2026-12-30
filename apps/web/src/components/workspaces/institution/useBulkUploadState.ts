'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ParsedRow } from './BulkUploadModal';
import { uploadBulkRoster } from '@/lib/bulk-upload';
import { pollBatchStatus, previewInviteWave, queueInviteWave, type InvitePreview } from './institutionApi';

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;

export function useBulkUploadState(
  institutionName: string,
  addToast: (t: { type: 'success' | 'error' | 'info' | 'warning'; title: string; message: string }) => void
) {
  const t = useTranslations('InstitutionWorkspace');
  const tp = useTranslations('institutionPolish');
  const [importStep, setImportStep] = useState<1 | 2 | 3 | 4>(1);
  const [rawCsvText, setRawCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<readonly ParsedRow[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSchedulingWave, setIsSchedulingWave] = useState(false);
  const [inviteChannel, setInviteChannel] = useState<'sms' | 'email'>('sms');
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(null);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [batchStatus, setBatchStatus] = useState<'idle' | 'uploading' | 'queued' | 'processing' | 'completed' | 'failed'>('idle');
  const [batchMetrics, setBatchMetrics] = useState({ totalRows: 0, validRows: 0, errorRows: 0 });

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const stopPolling = () => {
    if (pollIntervalRef.current !== null) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopPolling();
    };
  }, []);

  const handleDirectFileUpload = async (fileToUpload?: File) => {
    if (isUploading) return;
    const file = fileToUpload || selectedFile;
    if (!file) {
      addToast({ type: 'error', title: t('rosterUploadFailure'), message: t('rosterFileRequired') });
      return;
    }

    stopPolling();
    setIsUploading(true);
    setInvitePreview(null);
    setBatchMetrics({ totalRows: 0, validRows: 0, errorRows: 0 });
    setBatchStatus('uploading');
    setUploadStatusText(t('uploadingRoster'));

    try {
      const batchData = await uploadBulkRoster(institutionName, 'student', file);
      if (!mountedRef.current) return;
      const newBatchId = batchData.id;
      setActiveBatchId(newBatchId);
      setBatchStatus('queued');
      setImportStep(3);
      addToast({
        type: 'success',
        title: t('rosterQueued'),
        message: t('rosterQueuedDescription'),
      });

      let attempts = 0;
      pollIntervalRef.current = setInterval(async () => {
        attempts += 1;
        if (attempts > MAX_POLL_ATTEMPTS) {
          stopPolling();
          if (!mountedRef.current) return;
          setBatchStatus('failed');
          setIsUploading(false);
          addToast({
            type: 'warning',
            title: tp('pollTimeoutTitle'),
            message: tp('pollTimeoutDesc'),
          });
          return;
        }

        const statusData = await pollBatchStatus(newBatchId).catch(() => null);
        if (!mountedRef.current || !statusData) return;

        setBatchMetrics({
          totalRows: statusData.totalRows || 0,
          validRows: statusData.validRows || 0,
          errorRows: statusData.errorRows || 0,
        });

        if (statusData.status === 'completed') {
          stopPolling();
          setBatchStatus('completed');
          setIsUploading(false);
          const waveSize = Math.min(statusData.validRows || 0, 10_000);
          if (waveSize > 0) {
            try {
              const preview = await previewInviteWave(newBatchId, waveSize, {
                upTo: true,
                channel: inviteChannel,
              });
              if (mountedRef.current) setInvitePreview(preview);
            } catch {
              if (mountedRef.current) {
                setInvitePreview(null);
                addToast({ type: 'error', title: t('waveHeading'), message: t('wavePreviewFailed') });
              }
            }
          }
          if (mountedRef.current) {
            addToast({ type: 'success', title: t('batchSuccessTitle'), message: t('batchSuccessDesc') });
          }
        } else if (statusData.status === 'failed') {
          stopPolling();
          setBatchStatus('failed');
          setIsUploading(false);
          addToast({
            type: 'error',
            title: t('rosterImportFailure'),
            message: t('rosterImportFailureDescription'),
          });
        } else {
          setBatchStatus(statusData.status === 'processing' ? 'processing' : 'queued');
        }
      }, POLL_INTERVAL_MS);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setIsUploading(false);
      setBatchStatus('failed');
      const message = err instanceof Error && err.message === 'BULK_AADHAAR_UNSUPPORTED'
        ? t('aadhaarColumnUnsupported')
        : t('rosterUploadFailure');
      addToast({ type: 'error', title: t('rosterUploadFailure'), message });
    }
  };

  const handleSelectInviteChannel = async (channel: 'sms' | 'email') => {
    setInviteChannel(channel);
    if (!activeBatchId || batchStatus !== 'completed') return;
    const waveSize = Math.min(batchMetrics.validRows || 0, 10_000);
    if (waveSize <= 0) return;
    try {
      const preview = await previewInviteWave(activeBatchId, waveSize, { upTo: true, channel });
      if (mountedRef.current) setInvitePreview(preview);
    } catch {
      if (mountedRef.current) {
        setInvitePreview(null);
        addToast({ type: 'error', title: t('waveHeading'), message: t('wavePreviewFailed') });
      }
    }
  };

  const handleScheduleWave = async () => {
    if (!activeBatchId || !invitePreview || isSchedulingWave || batchStatus !== 'completed') return;
    setIsSchedulingWave(true);
    try {
      await queueInviteWave(activeBatchId, invitePreview);
      if (mountedRef.current) setImportStep(4);
    } catch {
      if (mountedRef.current) {
        addToast({ type: 'error', title: t('waveHeading'), message: t('waveQueueFailed') });
      }
    } finally {
      if (mountedRef.current) setIsSchedulingWave(false);
    }
  };

  return {
    importStep,
    setImportStep,
    rawCsvText,
    setRawCsvText,
    parsedRows,
    setParsedRows,
    selectedFile,
    setSelectedFile,
    isUploading,
    isSchedulingWave,
    inviteChannel,
    invitePreview,
    uploadStatusText,
    activeBatchId,
    batchStatus,
    batchMetrics,
    handleDirectFileUpload,
    handleSelectInviteChannel,
    handleScheduleWave,
  };
}
