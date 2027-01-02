'use client';
import { notifyCartChanged } from '../cart-storage';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '@/lib/alsvid-api';
import { ApiError, apiJson, postJson } from './account-api';
import { COMMON, LOGIN, NAV, ROLE, SECURITY } from '@/lib/account-text';
import { RegistrationForm } from './registration-form';
import { isValidEmail } from '@/lib/form-validation.mjs';

type AccountUser = { id: string; username: string; role: string };
type Status = 'loading' | 'guest' | 'forbidden' | 'owner' | 'error';

const NAV_ORDER = ['overview', 'orders', 'vehicles', 'favorites', 'notifications', 'testRides', 'service', 'repairs', 'addresses', 'security'] as const;
const NAV_PATH: Record<(typeof NAV_ORDER)[number], string> = {
  overview: '',
  orders: '/orders',
  vehicles: '/vehicles',
  favorites: '/favorites',
  notifications: '/notifications',
  testRides: '/test-rides',
  service: '/service',
  repairs: '/repairs',
  addresses: '/addresses',
  security: '/security',
};

// 登录后回跳目标必须是本站相对路径：拒绝绝对 URL 与协议相对地址（//evil.com），
// 避免开放重定向被用来做钓鱼跳板。
function safeReturnTo(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return value;
}

export function AccountShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const pathname = usePathname();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AccountUser | null>(null);

  const load = useCallback(async () => {
    try {
      const body = await apiJson<{ user: AccountUser | null }>('/api/auth/status');
      if (!body.user) {
        setUser(null);
        setStatus('guest');
        return;
      }
      setUser(body.user);
      // 车主中心只服务 owner；dealer / supplier / admin 走各自后台，不在此处暴露入口。
      setStatus(body.user.role === 'owner' ? 'owner' : 'forbidden');
    } catch (cause) {
      // 401/403 才是未登录；网络/服务错误不能装成未登录，否则用户会反复输密码。
      const status = cause instanceof ApiError ? cause.status : 0;
      setUser(null);
      setStatus(status === 401 || status === 403 ? 'guest' : 'error');
    } finally {
      notifyCartChanged();
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const logout = async () => {
    try { await postJson('/api/auth/logout', {}); } catch { /* 会话已失效也视为已退出 */ }
    setUser(null);
    setStatus('guest');
    notifyCartChanged();
  };

  if (status === 'loading') {
    return <main className="container account-page account-login"><div className="flow-skeleton" role="status" aria-busy="true"><p>{COMMON.loading[locale]}</p><span aria-hidden="true"/><span aria-hidden="true"/></div></main>;
  }

  if (status === 'error') {
    return <main className="container account-page account-login">
      <p className="eyebrow flow-eyebrow">{LOGIN.eyebrow[locale]}</p>
      <h1 className="account-title">{LOGIN.title[locale]}</h1>
      <section className="account-panel">
        <p className="account-error" role="alert">{COMMON.requestFailed[locale]}</p>
        <button className="account-ghost" type="button" onClick={() => { setStatus('loading'); void load(); }}>{COMMON.retry[locale]}</button>
      </section>
    </main>;
  }

  if (status !== 'owner') {
    return <LoginGate locale={locale} forbidden={status === 'forbidden'} username={user?.username || ''} onSignedIn={load} onLogout={logout} />;
  }

  return <main className="container account-page">
    <header className="account-head">
      <div>
        <p className="eyebrow flow-eyebrow">{NAV.overview[locale]}</p>
        <h1 className="account-title">{user?.username}</h1>
        <p className="account-muted">{ROLE[user?.role || 'owner']?.[locale] || user?.role}</p>
      </div>
      <button className="account-ghost" type="button" onClick={() => void logout()}>{SECURITY.logout[locale]}</button>
    </header>
    <nav className="account-nav" aria-label={NAV.overview[locale]}>
      {NAV_ORDER.map((key) => {
        const href = `/${locale}/account${NAV_PATH[key]}`;
        const active = key === 'overview' ? pathname === `/${locale}/account` : pathname.startsWith(href);
        return <Link key={key} className={active ? 'is-active' : undefined} href={href} aria-current={active ? 'page' : undefined}>{NAV[key][locale]}</Link>;
      })}
    </nav>
    {children}
  </main>;
}

function LoginGate({ locale, forbidden, username, onSignedIn, onLogout }: {
  locale: Locale;
  forbidden: boolean;
  username: string;
  onSignedIn: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const router = useRouter();
  const [form, setForm] = useState({ username, password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [emailLoginEnabled, setEmailLoginEnabled] = useState(false);
  const [mode, setMode] = useState<'password' | 'email'>('password');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string; code?: string }>({});

  useEffect(() => {
    let active = true;
    apiJson<{enabled:boolean}>('/api/auth/registration').then(value => {
      if (active) setEmailLoginEnabled(value.enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const changeMode = (next: 'password' | 'email') => {
    setMode(next);
    setChallenge('');
    setCode('');
    setError('');
    setFieldErrors({});
    setForm(current => ({...current, password:''}));
  };

  // 改密成功后跳回这里并带 ?changed=1：会话已被后端销毁，需要明确告知用户重新登录。
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('changed') === '1') setNotice(SECURITY.changed[locale]);
  }, [locale]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    // 自定义三语校验（表单 noValidate）：邮箱验证码模式邮箱无效时发送钮禁用，
    // 回车提交也先就近报错，不发请求、不出浏览器原生气泡。
    const errors: { username?: string; password?: string; code?: string } = {};
    if (mode === 'email') {
      if (!isValidEmail(form.username)) errors.username = LOGIN.emailInvalid[locale];
      else if (challenge && !/^\d{6}$/.test(code)) errors.code = LOGIN.codeInvalid[locale];
    } else {
      if (!form.username.trim()) errors.username = LOGIN.usernameRequired[locale];
      if (!form.password) errors.password = LOGIN.passwordRequired[locale];
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      const first = errors.username ? 'account-username' : errors.password ? 'account-password' : 'account-code';
      window.setTimeout(() => document.getElementById(first)?.focus(), 0);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (mode === 'email') {
        if (!challenge) {
          const result = await postJson<{challengeId:string}>('/api/auth/email-login/start', {email:form.username.trim(),locale});
          setChallenge(result.challengeId);
          return;
        }
        await postJson('/api/auth/email-login/verify',{email:form.username.trim(),challengeId:challenge,code});
      } else {
        await postJson('/api/auth/login', { username: form.username.trim(), password: form.password });
      }
      const returnTo = safeReturnTo(new URLSearchParams(window.location.search).get('returnTo'));
      await onSignedIn();
      if (returnTo) router.replace(returnTo);
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      setError(status === 401 ? (mode === 'email' ? LOGIN.invalidCode[locale] : LOGIN.invalid[locale]) : status === 429 ? LOGIN.rateLimited[locale] : status === 503 ? LOGIN.unavailable[locale] : COMMON.requestFailed[locale]);
    } finally {
      setBusy(false);
    }
  };

  if (forbidden) {
    return <main className="container account-page account-login">
      <p className="eyebrow flow-eyebrow">{LOGIN.eyebrow[locale]}</p>
      <h1 className="account-title">{LOGIN.title[locale]}</h1>
      <section className="account-panel">
        <p role="alert">{LOGIN.notOwner[locale]}</p>
        {username && <p className="account-muted">{username}</p>}
        <button className="account-ghost" type="button" onClick={() => void onLogout()}>{SECURITY.logout[locale]}</button>
      </section>
    </main>;
  }

  return <main className="container account-page account-login">
    <p className="eyebrow flow-eyebrow">{LOGIN.eyebrow[locale]}</p>
    <h1 className="account-title">{LOGIN.title[locale]}</h1>
    <p className="lede">{LOGIN.lede[locale]}</p>
    {notice && <p className="account-success" role="status">{notice}</p>}
    {emailLoginEnabled && <div className="account-login-method">
      <button type="button" className="account-ghost" aria-pressed={mode==='password'} disabled={busy} onClick={()=>changeMode('password')}>{LOGIN.passwordLogin[locale]}</button>
      <button type="button" className="account-ghost" aria-pressed={mode==='email'} disabled={busy} onClick={()=>changeMode('email')}>{LOGIN.emailLogin[locale]}</button>
    </div>}
    <form className="account-form" noValidate onSubmit={submit}>
      <label>{mode === 'email' ? LOGIN.email[locale] : LOGIN.username[locale]}
        <input id="account-username" aria-required="true" aria-invalid={fieldErrors.username?true:undefined} aria-describedby={fieldErrors.username?'account-username-error':undefined} type={mode==='email'?'email':'text'} inputMode={mode==='email'?'email':undefined} autoComplete={mode==='email'?'email':'username'} maxLength={254} disabled={busy || (mode==='email' && !!challenge)} value={form.username} onBlur={(event) => { if (mode==='email' && (event.target.value.trim() || fieldErrors.username)) setFieldErrors(current => ({ ...current, username: isValidEmail(event.target.value) ? undefined : LOGIN.emailInvalid[locale] })); }} onChange={(event) => { const value = event.target.value; setForm((current) => ({ ...current, username: value })); if (fieldErrors.username) setFieldErrors(current => ({ ...current, username: mode==='email' ? (isValidEmail(value) ? undefined : LOGIN.emailInvalid[locale]) : (value.trim() ? undefined : LOGIN.usernameRequired[locale]) })); }} />
        {fieldErrors.username && <small id="account-username-error" className="account-field-error" role="alert">{fieldErrors.username}</small>}
      </label>
      {mode==='password' ? <label>{LOGIN.password[locale]}
        <input id="account-password" aria-required="true" aria-invalid={fieldErrors.password?true:undefined} aria-describedby={fieldErrors.password?'account-password-error':undefined} type="password" autoComplete="current-password" maxLength={200} value={form.password} onChange={(event) => { const value = event.target.value; setForm((current) => ({ ...current, password: value })); if (fieldErrors.password) setFieldErrors(current => ({ ...current, password: value ? undefined : LOGIN.passwordRequired[locale] })); }} />
        {fieldErrors.password && <small id="account-password-error" className="account-field-error" role="alert">{fieldErrors.password}</small>}
      </label> : challenge && <>
        <p className="account-muted" role="status">{LOGIN.codeSent[locale]}</p>
        <label>{LOGIN.code[locale]}<input id="account-code" aria-required="true" aria-invalid={fieldErrors.code?true:undefined} aria-describedby={fieldErrors.code?'account-code-error':undefined} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event=>{const value=event.target.value.replace(/\D/g,'').slice(0,6);setCode(value);if(fieldErrors.code)setFieldErrors(current=>({...current,code:/^\d{6}$/.test(value)?undefined:LOGIN.codeInvalid[locale]}))}}/>{fieldErrors.code && <small id="account-code-error" className="account-field-error" role="alert">{fieldErrors.code}</small>}</label>
        <button type="button" className="account-ghost" disabled={busy} onClick={()=>changeMode('email')}>{LOGIN.resendCode[locale]}</button>
      </>}
      {error && <p className="account-error" role="alert">{error}</p>}
      <button className="button" type="submit" disabled={busy || (mode==='email' ? (challenge ? code.length!==6 : !isValidEmail(form.username)) : !form.username.trim() || !form.password)}>{busy ? COMMON.submitting[locale] : mode==='email' && !challenge ? LOGIN.sendCode[locale] : LOGIN.submit[locale]}</button>
    </form>
    <RegistrationForm locale={locale} onRegistered={email=>{changeMode('password');setForm({username:email,password:''});setNotice(locale==='de'?'E-Mail bestätigt. Bitte melden Sie sich an.':locale==='en'?'Email verified. Please sign in.':'邮箱验证成功，请登录。')}}/>
    <p className="account-note">{LOGIN.notice[locale]}</p>
  </main>;
}
