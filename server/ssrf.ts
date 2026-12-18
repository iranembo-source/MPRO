import { isPrivateOrLocalHostname } from '../shared/ipSafety.ts';

export { isPrivateOrLocalHostname };

export function validateSubscriptionUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'آدرس لینک اشتراک معتبر نیست.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'فقط پروتکل‌های https یا http مجاز هستند.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'آدرس نباید شامل نام کاربری یا رمز عبور باشد.' };
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return { ok: false, error: 'دسترسی به آدرس‌های داخلی یا محلی مسدود است.' };
  }

  return { ok: true, url: parsed };
}
