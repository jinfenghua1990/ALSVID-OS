'use client';
import { useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '@/lib/alsvid-api';
import { apiJson, postJson, ApiError } from './account-api';
import { isValidEmail } from '@/lib/form-validation.mjs';

const copy = {
  de: { title: 'Konto erstellen', email: 'E-Mail', send: 'Bestätigungscode senden', code: '6-stelliger Code', password: 'Passwort (8–20 Zeichen, Buchstaben und Zahlen)', confirm: 'Konto erstellen', retry: 'Andere E-Mail / neuer Code', sent: 'Code angefordert. Prüfen Sie Ihren Posteingang.', error: 'Registrierung nicht möglich. Bitte prüfen Sie Ihre Angaben.', limited: 'Zu viele Versuche. Bitte später erneut versuchen.', exists: 'Konto vorhanden. Bitte melden Sie sich an oder kontaktieren Sie den Support.', emailInvalid: 'Bitte eine gültige E-Mail-Adresse eingeben.', codeInvalid: 'Bitte den 6-stelligen Code eingeben.', passwordInvalid: 'Passwort: 8–20 Zeichen mit Buchstaben und Zahlen.' },
  en: { title: 'Create an account', email: 'Email', send: 'Send verification code', code: '6-digit code', password: 'Password (8–20 characters, letters and numbers)', confirm: 'Create account', retry: 'Change email / new code', sent: 'Code requested. Check your inbox.', error: 'Registration unavailable. Check your details.', limited: 'Too many attempts. Try again later.', exists: 'Account exists. Sign in or contact support.', emailInvalid: 'Please enter a valid email address.', codeInvalid: 'Enter the 6-digit code.', passwordInvalid: 'Password: 8–20 characters with letters and numbers.' },
  zh: { title: '注册消费者账号', email: '邮箱', send: '发送验证码', code: '6位验证码', password: '密码（8–20位，包含英文字母和数字）', confirm: '创建账号', retry: '更换邮箱 / 重新发送', sent: '验证码已请求，请查看邮箱。', error: '注册未成功，请检查信息。', limited: '尝试次数过多，请稍后重试。', exists: '账号已存在，请登录或联系支持。', emailInvalid: '请输入有效的电子邮箱。', codeInvalid: '请输入 6 位验证码。', passwordInvalid: '密码须为 8–20 位且包含字母和数字。' },
};

const passwordValid = (value: string) => /^(?=.*[A-Za-z])(?=.*[0-9]).{8,20}$/.test(value);

export function RegistrationForm({ locale, onRegistered }: { locale: Locale; onRegistered: (email: string) => void }) {
  const t = copy[locale];
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; code?: string; password?: string }>({});

  useEffect(() => {
    let active = true;
    apiJson<{ enabled: boolean }>('/api/auth/registration').then(x => { if (active) setEnabled(x.enabled); }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!enabled) return null;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    // 自定义三语校验（noValidate）：邮箱无效时发送钮禁用，回车也先就近报错。
    const trimmedEmail = email.trim();
    const errors: { email?: string; code?: string; password?: string } = {};
    if (!isValidEmail(trimmedEmail)) errors.email = t.emailInvalid;
    else if (challenge && !/^\d{6}$/.test(code)) errors.code = t.codeInvalid;
    else if (challenge && !passwordValid(password)) errors.password = t.passwordInvalid;
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      const first = errors.email ? 'register-email' : errors.code ? 'register-code' : 'register-password';
      window.setTimeout(() => document.getElementById(first)?.focus(), 0);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (!challenge) {
        const r = await postJson<{ challengeId: string }>('/api/auth/registration/start', { email: trimmedEmail, locale });
        setEmail(trimmedEmail);
        setChallenge(r.challengeId);
      } else {
        await postJson('/api/auth/registration/verify', { email: trimmedEmail, challengeId: challenge, code, password });
        onRegistered(trimmedEmail);
        setPassword('');
        setCode('');
        setChallenge('');
        setOpen(false);
      }
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      setError(status === 429 ? t.limited : status === 409 ? t.exists : t.error);
    } finally {
      setBusy(false);
    }
  };

  return <section className="account-panel">
    <button type="button" className="account-ghost" onClick={() => setOpen(x => !x)} aria-expanded={open}>{t.title}</button>
    {open && <form className="account-form" noValidate onSubmit={submit}>
      <label>{t.email}
        <input id="register-email" aria-required="true" aria-invalid={fieldErrors.email ? true : undefined} aria-describedby={fieldErrors.email ? 'register-email-error' : undefined} type="email" inputMode="email" autoComplete="email" maxLength={254} disabled={!!challenge || busy} value={email}
          onBlur={e => { if (e.target.value.trim() || fieldErrors.email) setFieldErrors(current => ({ ...current, email: isValidEmail(e.target.value) ? undefined : t.emailInvalid })); }}
          onChange={e => { const value = e.target.value; setEmail(value); if (fieldErrors.email) setFieldErrors(current => ({ ...current, email: isValidEmail(value) ? undefined : t.emailInvalid })); }} />
        {fieldErrors.email && <small id="register-email-error" className="account-field-error" role="alert">{fieldErrors.email}</small>}
      </label>
      {challenge && <>
        <p role="status">{t.sent}</p>
        <label>{t.code}
          <input id="register-code" aria-required="true" aria-invalid={fieldErrors.code ? true : undefined} aria-describedby={fieldErrors.code ? 'register-code-error' : undefined} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={e => { const value = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(value); if (fieldErrors.code) setFieldErrors(current => ({ ...current, code: /^\d{6}$/.test(value) ? undefined : t.codeInvalid })); }} />
          {fieldErrors.code && <small id="register-code-error" className="account-field-error" role="alert">{fieldErrors.code}</small>}
        </label>
        <label>{t.password}
          <input id="register-password" aria-required="true" aria-invalid={fieldErrors.password ? true : undefined} aria-describedby={fieldErrors.password ? 'register-password-error' : undefined} type="password" autoComplete="new-password" maxLength={20} value={password}
            onChange={e => { const value = e.target.value; setPassword(value); if (fieldErrors.password) setFieldErrors(current => ({ ...current, password: passwordValid(value) ? undefined : t.passwordInvalid })); }} />
          {fieldErrors.password && <small id="register-password-error" className="account-field-error" role="alert">{fieldErrors.password}</small>}
        </label>
        <button type="button" className="account-ghost" disabled={busy} onClick={() => { setChallenge(''); setCode(''); setPassword(''); setError(''); setFieldErrors({}); }}>{t.retry}</button>
      </>}
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={busy || (challenge ? code.length !== 6 || !passwordValid(password) : !isValidEmail(email))}>{busy ? '…' : challenge ? t.confirm : t.send}</button>
    </form>}
  </section>;
}
