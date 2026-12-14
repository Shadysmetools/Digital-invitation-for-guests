'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const COPY = {
  en: {
    dir: 'ltr',
    title: 'Share your photos with us',
    lead: 'Every photo you take tonight becomes a memory for Shady & Hana.',
    name: 'Your name',
    namePh: 'So we know who took them',
    pick: 'Choose or take photos',
    more: 'Add more photos',
    sending: 'Sending your photos…',
    thanks: (n) => `Thank you! ${n} ${n === 1 ? 'photo' : 'photos'} shared with Shady & Hana 🤍`,
    failed: 'Some photos didn’t send. Tap “Try again”.',
    retry: 'Try again',
    needName: 'Please write your name first.',
    busy: 'Lots of photos at once! Please wait a few minutes and try again.',
    full: 'The photo album is full. Thank you so much!',
    error: 'Something went wrong. Please check your connection and try again.',
  },
  ar: {
    dir: 'rtl',
    title: 'شاركونا صوركم',
    lead: 'كل صورة بتصوروها النهارده هتفضل ذكرى لشادي وهنا.',
    name: 'اسمكم',
    namePh: 'عشان نعرف مين صوّر',
    pick: 'اختاروا أو صوّروا صور',
    more: 'ضيفوا صور تانية',
    sending: 'جاري إرسال الصور…',
    thanks: (n) => `شكرًا! وصل لشادي وهنا ${n} ${n === 1 ? 'صورة' : 'صور'} 🤍`,
    failed: 'في صور ماتبعتتش. اضغطوا «حاولوا تاني».',
    retry: 'حاولوا تاني',
    needName: 'اكتبوا اسمكم الأول.',
    busy: 'صور كتير مرة واحدة! استنوا دقايق وحاولوا تاني.',
    full: 'ألبوم الصور اتملا. شكرًا جدًا!',
    error: 'حصلت مشكلة. اتأكدوا من النت وحاولوا تاني.',
  },
};

const BATCH = 10;
const MAX_SIDE = 2000;

let supabase;
const storage = () => {
  supabase ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabase.storage.from('photos');
};

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/** Shrinks a photo on the phone before sending: about 2000px and a few hundred KB instead of several MB. */
async function shrink(file) {
  try {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (blob) return blob;
  } catch {
    // fall through and send the original
  }
  return file;
}

export default function PhotoUpload() {
  const [lang, setLang] = useState('en');
  const [name, setName] = useState('');
  const [items, setItems] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const t = COPY[lang];

  useEffect(() => {
    const stored = localStorage.getItem('lang');
    setLang(stored === 'ar' || stored === 'en' ? stored : navigator.language?.startsWith('ar') ? 'ar' : 'en');
    setName(localStorage.getItem('photoName') ?? '');
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
  }, [lang, t.dir]);

  function choose(next) {
    localStorage.setItem('lang', next);
    setLang(next);
  }

  const update = (id, patch) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  async function send(batch) {
    setBusy(true);
    setNote('');
    for (let i = 0; i < batch.length; i += BATCH) {
      const part = batch.slice(i, i + BATCH);
      part.forEach((it) => update(it.id, { state: 'sending' }));
      let uploads;
      try {
        const res = await fetch('/api/photos', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: name.trim(), count: part.length }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setNote(res.status === 429 ? t.busy : res.status === 409 ? t.full : t.error);
          part.forEach((it) => update(it.id, { state: 'failed' }));
          continue;
        }
        uploads = data.uploads;
      } catch {
        setNote(t.error);
        part.forEach((it) => update(it.id, { state: 'failed' }));
        continue;
      }
      await Promise.all(part.map(async (it, k) => {
        try {
          const blob = await shrink(it.file);
          const { error } = await storage().uploadToSignedUrl(uploads[k].path, uploads[k].token, blob, {
            contentType: blob.type || 'image/jpeg',
          });
          update(it.id, { state: error ? 'failed' : 'done' });
        } catch {
          update(it.id, { state: 'failed' });
        }
      }));
    }
    setBusy(false);
  }

  function pick(e) {
    const files = [...(e.target.files ?? [])].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name));
    e.target.value = '';
    if (!files.length) return;
    const batch = files.map((file, i) => ({ id: `${Date.now()}-${i}`, file, preview: URL.createObjectURL(file), state: 'waiting' }));
    setItems((list) => [...list, ...batch]);
    send(batch);
  }

  function open() {
    if (!name.trim()) {
      setNote(t.needName);
      return;
    }
    localStorage.setItem('photoName', name.trim());
    input.current?.click();
  }

  const done = items.filter((it) => it.state === 'done').length;
  const failed = items.filter((it) => it.state === 'failed');

  return (
    <main className="photopage">
      <div className="langpill" role="group" aria-label="Language">
        <button type="button" aria-pressed={lang === 'en'} onClick={() => choose('en')} lang="en">English</button>
        <button type="button" aria-pressed={lang === 'ar'} onClick={() => choose('ar')} lang="ar">العربية</button>
      </div>
      <section className="photocard">
        <p className="pnames">Shady &amp; Hana</p>
        <p className="pdate">18 · 12 · 2026</p>
        <h1>{t.title}</h1>
        <p className="plead">{t.lead}</p>
        <label>
          {t.name}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} maxLength={60} autoComplete="name" dir="auto" />
        </label>
        <input ref={input} className="pfile" type="file" accept="image/*" multiple onChange={pick} />
        <button type="button" className="primary" onClick={open} disabled={busy}>
          {busy ? t.sending : items.length ? t.more : t.pick}
        </button>
        {note && <p className="msg" role="alert">{note}</p>}
        {done > 0 && !busy && <p className="pthanks" role="status">{t.thanks(done)}</p>}
        {failed.length > 0 && !busy && (
          <button type="button" className="outline" onClick={() => send(failed)}>{t.retry}</button>
        )}
        {failed.length > 0 && !busy && !note && <p className="msg">{t.failed}</p>}
        {items.length > 0 && (
          <div className="pthumbs">
            {items.map((it) => (
              <figure key={it.id} className={it.state}>
                <img src={it.preview} alt="" />
                <span aria-hidden="true">{it.state === 'done' ? '✓' : it.state === 'failed' ? '!' : ''}</span>
              </figure>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
