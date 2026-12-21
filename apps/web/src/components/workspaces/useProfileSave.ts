'use client';

import { useRef, useState, type FormEvent } from 'react';

export function useProfileSave(save: (event: FormEvent) => Promise<void>) {
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await save(event);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return { saving, submit };
}
