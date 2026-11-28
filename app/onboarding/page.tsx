'use client';

// The beauty-profile quiz.
// /onboarding            → full quiz, step 1
// /onboarding?step=3&edit=1 → edit just that one answer, then back to /profile

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { CloseIcon } from '@/components/Icons';
import { QUIZ, SHADES, UNDERTONES } from '@/lib/constants';

function Quiz() {
  const params = useSearchParams();
  const router = useRouter();
  const { profile, updateProfile } = useProfile();
  const step = Math.min(Math.max(Number(params.get('step') ?? 0), 0), QUIZ.length - 1);
  const edit = params.get('edit') === '1';
  const q = QUIZ[step];
  const last = step === QUIZ.length - 1;

  const go = (n: number) => router.push(`/onboarding?step=${n}`);
  const finish = () => {
    updateProfile({ onboarded: true });
    router.push('/onboarding/done');
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-30px)] max-w-md flex-col">
      <div className="flex items-center gap-3 py-4 pl-5 pr-3">
        <div className="flex flex-1 flex-col gap-2">
          <span className="text-xs font-bold text-muted">{edit ? 'Edit your profile' : `Step ${step + 1} of ${QUIZ.length}`}</span>
          <div className="h-1.5 overflow-hidden rounded-full bg-soft">
            <div className="h-1.5 rounded-full bg-brand" style={{ width: `${edit ? 100 : ((step + 1) / QUIZ.length) * 100}%` }} />
          </div>
        </div>
        <button type="button" aria-label="Close" onClick={() => router.push(edit ? '/profile' : '/home')} className="flex h-11 w-11 items-center justify-center rounded-md">
          <CloseIcon />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-5 pb-5 pt-3">
        <h1 className="h1">{q.title}</h1>
        <p className="mb-3 text-sm leading-relaxed text-muted">{q.sub}</p>

        {q.kind === 'single' && (
          <div className="flex flex-col gap-2.5">
            {q.options.map(([label, hint]) => {
              const on = profile[q.key] === label;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => updateProfile({ [q.key]: label })}
                  className={`flex flex-col gap-0.5 rounded-md border-2 px-4 py-3.5 text-left ${on ? 'border-brand bg-brand-tint' : 'border-line bg-white'}`}
                >
                  <span className={`text-[15px] ${on ? 'font-extrabold' : 'font-bold'}`}>{label}</span>
                  <span className="text-[13px] text-muted">{hint}</span>
                </button>
              );
            })}
          </div>
        )}

        {q.kind === 'multi' && (
          <div className="flex flex-wrap gap-2.5">
            {q.options.map((label) => {
              const list = profile[q.key] ?? [];
              const on = list.includes(label);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => updateProfile({ [q.key]: on ? list.filter((x) => x !== label) : [...list, label] })}
                  className={`h-[46px] rounded-full border-2 px-4 text-sm ${on ? 'border-brand bg-brand-tint font-extrabold text-brand-dark' : 'border-line bg-white font-semibold'}`}
                >
                  {on ? '✓ ' : ''}
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {q.kind === 'shade' && (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center gap-3.5 rounded-md bg-soft p-3.5">
              <span className="h-14 w-14 shrink-0 rounded-md border border-black/10" style={{ background: SHADES[profile.shade].hex }} />
              <div className="flex flex-col">
                <span className="text-[17px] font-extrabold">{SHADES[profile.shade].label}</span>
                <span className="text-[13px] text-muted">{profile.undertone} undertone</span>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {SHADES.map((s, i) => (
                <button
                  key={s.label}
                  type="button"
                  aria-label={s.label}
                  aria-pressed={profile.shade === i}
                  onClick={() => updateProfile({ shade: i })}
                  className={`h-[54px] rounded-md ${profile.shade === i ? 'border-[3px] border-ink' : 'border border-black/10'}`}
                  style={{ background: s.hex }}
                />
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {UNDERTONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={profile.undertone === t}
                  onClick={() => updateProfile({ undertone: t })}
                  className={`h-[42px] rounded-md border-2 text-[13px] ${profile.undertone === t ? 'border-brand bg-brand-tint font-extrabold text-brand-dark' : 'border-line font-semibold'}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 flex gap-2.5 border-t border-line bg-white px-5 pb-5 pt-3">
        <button
          type="button"
          className="h-[52px] w-24 shrink-0 rounded-md border border-[#E2DAE5] text-[15px] font-bold"
          onClick={() => (edit ? router.push('/profile') : step === 0 ? router.push('/login') : go(step - 1))}
        >
          {edit ? 'Cancel' : 'Back'}
        </button>
        {q.optional && !edit && (
          <button type="button" className="h-[52px] w-24 shrink-0 rounded-md text-[15px] font-bold text-muted" onClick={() => (last ? finish() : go(step + 1))}>
            Skip
          </button>
        )}
        <button type="button" className="btn-primary h-[52px] flex-1" onClick={() => (edit ? router.push('/profile') : last ? finish() : go(step + 1))}>
          {edit ? 'Save' : last ? 'Finish' : 'Next'}
        </button>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense>
      <Quiz />
    </Suspense>
  );
}
