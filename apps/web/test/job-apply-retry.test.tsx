import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import { Button } from '@indian-job-portal/ui';
import { JobApplyButton } from '../src/components/jobs/JobApplyButton';
import en from '../messages/en.json';

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));
vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({ currentUserRole: 'jobseeker', isAuthenticated: true, addToast }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('recovers a paid application when the response is lost after commit', async () => {
  const submit = vi.fn()
    .mockRejectedValueOnce(new Error('Submission committed but its response was lost'))
    .mockResolvedValueOnce(Response.json({
      code: 'APPLICATION_ALREADY_SUBMITTED',
      error: 'APPLICATION_ALREADY_SUBMITTED',
    }, { status: 400 }));
  vi.stubGlobal('fetch', submit);

  let apply: (() => Promise<void>) | undefined;
  function CaptureApplyButton() {
    const tree = JobApplyButton({
      jobId: 'paid-job', jobTitle: 'Apprentice', companyName: 'Example', companyId: 'example',
    });
    const button = React.Children.toArray(tree.props.children).find(
      (child): child is React.ReactElement<{ onClick: () => Promise<void> }> =>
        React.isValidElement(child) && child.type === Button,
    );
    apply = button?.props.onClick;
    return tree;
  }
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <CaptureApplyButton />
    </NextIntlClientProvider>,
  );

  expect(apply).toBeTypeOf('function');
  await apply!();
  expect(addToast).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }));
  await apply!();
  expect(submit).toHaveBeenCalledTimes(2);
  expect(addToast).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'info', title: 'Already Applied' }));
});
