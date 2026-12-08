import type { NodeRole, TransmissionChannel } from '../types/domain';

const CASE_FRIENDLY_NAMES: Record<string, string> = {
  'MS1037-2026-001': 'Mateo R.',
  'MS1037-2026-002': 'Camila V.',
  'MS1037-2026-003': 'Jordan T.',
  'ACT-MS-408': 'Lisa M.',
  'ACT-MS-411': 'Noah G.',
  'ACT-MS-415': 'Ava W.',
  'ACT-MS-419': 'Leo S.',
  'CHAIN-MS-1042': 'Tom H.',
  'CHAIN-MS-1049': 'Maya K.',
  'CHAIN-MS-1056': 'Eli P.',
  'CHAIN-MS-1063': 'Sara L.',
  'CHAIN-MS-1071': 'Owen D.',
};

const TRACT_FRIENDLY_NAMES: Record<string, string> = {
  '28011950100': 'Cleveland · Bolivar Co. (Rural Delta)',
  '28049001800': 'West Jackson · Hinds Co.',
  '28053950200': 'Belzoni · Humphreys Co. (Lower Delta)',
  '28083950300': 'Greenwood · Leflore Co. (Central Delta)',
  '28151000600': 'Greenville · Washington Co. (River Delta)',
  '28089030104': 'North Jackson · Madison Co.',
};

const PROVIDER_SHORT_ALIASES: Record<string, string> = {
  'SYN-PROV-MS-001': 'Delta Community Pediatrics',
  'SYN-PROV-MS-002': 'Riverbend Well-Child Clinic',
  'SYN-PROV-MS-003': 'Leflore Family Pediatrics',
  'SYN-PROV-MS-012': 'Delta Regional Intake Hub',
  'SYN-PROV-MS-014': 'Central Capitol Intake Hub',
  'SYN-PROV-MS-101': 'Magnolia Developmental Center',
  'SYN-PROV-MS-102': 'Yazoo Bilingual Eval Center',
  'SYN-PROV-MS-103': 'Bolivar Mobile & Speech Center',
  'SYN-PROV-MS-104': 'Pine Belt Private Clinic',
  'SYN-PROV-MS-105': 'Capitol Multilingual Eval Center',
  'SYN-PROV-MS-201': 'First Steps Speech & Motor Therapy',
  'SYN-PROV-MS-202': 'Delta Home-Visit Therapy Team',
  'SYN-PROV-MS-203': 'Capitol Early Autism & Therapy',
};

export function cleanOrgName(rawName: string, providerId?: string): string {
  if (providerId && PROVIDER_SHORT_ALIASES[providerId]) {
    return PROVIDER_SHORT_ALIASES[providerId];
  }
  return rawName
    .replace(/\[Synthetic\]\s*/gi, '')
    .replace(/Multidisciplinary Eval Hub/gi, 'Eval Center')
    .replace(/Part C Intake Hub/gi, 'Intake Hub')
    .trim();
}

export function friendlyProviderTag(providerId: string): string {
  const num = providerId.split('-').pop() || providerId;
  if (providerId.endsWith('-012') || providerId.endsWith('-014')) {
    return `Hub ${num}`;
  }
  if (providerId.includes('-00')) {
    return `Clinic ${num}`;
  }
  if (providerId.includes('-10')) {
    return `Center ${num}`;
  }
  return `Team ${num}`;
}

export function friendlyRoleLabel(role: NodeRole): string {
  switch (role) {
    case 'Screening_Pediatric_Clinic':
      return 'Stop 1 · Pediatric Clinic';
    case 'Part_C_Intake_Coordinator':
      return 'Stop 2 · Intake Hub';
    case 'Multidisciplinary_Eval_Hub':
      return 'Stop 3 · Eval Center';
    case 'EI_Therapy_Vendor':
      return 'Final · Therapy Team';
  }
}

export function friendlyChannelLabel(
  channel: TransmissionChannel | string
): string {
  if (channel === 'ehr_electronic_portal') return 'Digital Portal';
  if (channel === 'paper_fax') return 'Paper Fax';
  if (channel === 'phone_voicemail') return 'Phone Call';
  return channel;
}

export function friendlyTractName(
  geoid: string,
  fallbackLabel?: string
): string {
  if (TRACT_FRIENDLY_NAMES[geoid]) {
    return TRACT_FRIENDLY_NAMES[geoid];
  }
  if (fallbackLabel) {
    return fallbackLabel.replace(/Tract\s+[0-9.]+\s*/i, '').trim();
  }
  return `Area ${geoid.slice(-4)}`;
}

export function friendlyCaseName(
  caseId: string,
  displayLabel?: string
): string {
  if (CASE_FRIENDLY_NAMES[caseId]) {
    return CASE_FRIENDLY_NAMES[caseId];
  }
  if (displayLabel) {
    const match = displayLabel.match(/\(([^,)]+)/);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return caseId;
}

export function computeRouteScore(
  totalDays: number,
  dropoffPct: number,
  compliant45d: boolean
): number {
  if (!compliant45d) {
    return Math.max(18, Math.round(60 - (totalDays - 45) * 1.1));
  }
  const speedPoints = Math.max(0, 45 - totalDays) * 0.7;
  const safetyPoints = Math.max(0, 25 - dropoffPct) * 0.45;
  return Math.min(99, Math.max(72, Math.round(70 + speedPoints + safetyPoints)));
}

export function humanizeDbProse(text?: string): string {
  if (!text) return '';
  let out = text
    .replace(/\[Synthetic\]\s*/gi, '')
    .replace(/ehr_electronic_portal/g, 'Digital Portal')
    .replace(/paper_fax/g, 'Paper Fax')
    .replace(/phone_voicemail/g, 'Phone Call')
    .replace(/bilingual_services_listed\s*=\s*(true|false|TRUE|FALSE)/gi, 'bilingual staffing')
    .replace(/bilingual_services_listed/gi, 'bilingual staffing')
    .replace(/accepts_medicaid/gi, 'Medicaid acceptance')
    .replace(/no_vehicle_rate/gi, 'no-car household rate')
    .replace(/limited_english_rate/gi, 'census language estimate')
    .replace(/poverty_rate/gi, 'child poverty rate')
    .replace(/active_waitlist_count/gi, 'waitlist size')
    .replace(/audit_\*/gi, 'demographic audit data')
    .replace(/Multidisciplinary_Eval_Hub/gi, 'Evaluation Center')
    .replace(/EI_Therapy_Vendor/gi, 'Therapy Team')
    .replace(/Part_C_Intake_Coordinator/gi, 'Intake Hub');

  for (const [id, alias] of Object.entries(PROVIDER_SHORT_ALIASES)) {
    out = out.split(id).join(alias);
  }
  return out;
}
