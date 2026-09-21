import { db } from '@/services/firestore';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

export interface DlpRuleConfig {
  maskCreditCards: boolean;
  maskNationalId: boolean;
  maskApiKeys: boolean;
  maskPhoneNumbers: boolean;
  maskEmails: boolean;
  customBlacklist: string[];
}

export interface DlpScanResult {
  sanitizedText: string;
  hasMatches: boolean;
  matchesCount: number;
  detectedTypes: string[];
}

export const DEFAULT_DLP_CONFIG: DlpRuleConfig = {
  maskCreditCards: true,
  maskNationalId: true,
  maskApiKeys: true,
  maskPhoneNumbers: false,
  maskEmails: false,
  customBlacklist: ['password', 'secret_token', 'confidential_key'],
};

/**
 * Scans and redacts sensitive information from input text based on DLP rules.
 */
export function scanAndSanitizeText(text: string, config: DlpRuleConfig = DEFAULT_DLP_CONFIG): DlpScanResult {
  if (!text) {
    return { sanitizedText: text, hasMatches: false, matchesCount: 0, detectedTypes: [] };
  }

  let sanitized = text;
  let matchesCount = 0;
  const detectedTypes: string[] = [];

  // 1. Credit Cards (13 to 19 digits)
  if (config.maskCreditCards) {
    const cardRegex = /\b(?:\d[ -]*?){13,19}\b/g;
    const matches = sanitized.match(cardRegex);
    if (matches && matches.length > 0) {
      matchesCount += matches.length;
      if (!detectedTypes.includes('Credit Card')) detectedTypes.push('Credit Card');
      sanitized = sanitized.replace(cardRegex, '[REDACTED_CREDIT_CARD]');
    }
  }

  // 2. National ID / MyKad / SSN (e.g. 900101-14-5566 or 000-00-0000)
  if (config.maskNationalId) {
    const idRegex = /\b\d{6}-\d{2}-\d{4}\b|\b\d{3}-\d{2}-\d{4}\b/g;
    const matches = sanitized.match(idRegex);
    if (matches && matches.length > 0) {
      matchesCount += matches.length;
      if (!detectedTypes.includes('National ID')) detectedTypes.push('National ID');
      sanitized = sanitized.replace(idRegex, '[REDACTED_NATIONAL_ID]');
    }
  }

  // 3. API Keys & Secrets (e.g., sk-..., AIzaSy..., ghp_...)
  if (config.maskApiKeys) {
    const apiKeyRegex = /(?:sk-[a-zA-Z0-9]{20,}|AIzaSy[a-zA-Z0-9_-]{33}|ghp_[a-zA-Z0-9]{36}|bearer\s+[a-zA-Z0-9._-]{20,})/gi;
    const matches = sanitized.match(apiKeyRegex);
    if (matches && matches.length > 0) {
      matchesCount += matches.length;
      if (!detectedTypes.includes('API Key / Secret')) detectedTypes.push('API Key / Secret');
      sanitized = sanitized.replace(apiKeyRegex, '[REDACTED_API_KEY]');
    }
  }

  // 4. Phone Numbers (e.g. +6012-3456789 or 012-3456789)
  if (config.maskPhoneNumbers) {
    const phoneRegex = /\b(?:\+?\d{1,3}[- .]?)?\(?\d{2,4}\)?[- .]?\d{3,4}[- .]?\d{3,4}\b/g;
    const matches = sanitized.match(phoneRegex);
    if (matches && matches.length > 0) {
      matchesCount += matches.length;
      if (!detectedTypes.includes('Phone Number')) detectedTypes.push('Phone Number');
      sanitized = sanitized.replace(phoneRegex, '[REDACTED_PHONE]');
    }
  }

  // 5. Custom Blacklist Words
  if (config.customBlacklist && config.customBlacklist.length > 0) {
    config.customBlacklist.forEach((word) => {
      const trimmed = word.trim();
      if (!trimmed) return;
      const customRegex = new RegExp(`\\b${trimmed.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'gi');
      const matches = sanitized.match(customRegex);
      if (matches && matches.length > 0) {
        matchesCount += matches.length;
        if (!detectedTypes.includes('Custom Keyword')) detectedTypes.push('Custom Keyword');
        sanitized = sanitized.replace(customRegex, '[REDACTED_CONFIDENTIAL]');
      }
    });
  }

  return {
    sanitizedText: sanitized,
    hasMatches: matchesCount > 0,
    matchesCount,
    detectedTypes,
  };
}

/**
 * Logs DLP audit events to Firestore asynchronously for security compliance
 */
export async function logDlpAuditEvent(userId: string, businessId: string, result: DlpScanResult, source: string) {
  if (!result.hasMatches || !userId) return;
  try {
    await addDoc(collection(db, 'dlp_audit_logs'), {
      userId,
      businessId: businessId || '',
      source,
      matchesCount: result.matchesCount,
      detectedTypes: result.detectedTypes,
      timestamp: serverTimestamp(),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Failed to log DLP audit event:", err);
  }
}
