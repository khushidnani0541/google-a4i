import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  Lock,
  Send,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  CanonicalIntakeCase,
  CareNode,
  ConcernDomain,
  HomeLanguage,
  MsdhForm1037SubmissionReceipt,
  RoutingRecommendationResponse,
  SampleFormPreset,
  TransmissionChannel,
} from '../types/domain';
import {
  ACS_TRACTS_BY_STATE,
  getProvidersForState,
  SAMPLE_FORM_PRESETS,
  STATE_PROGRAMS,
} from '../data/mockMultiStateData';
import {
  formatOfficialMsdhForm1037Packet,
  parseRawIntakeForm,
  submitMsdhForm1037,
} from '../services/api';
import { validateLeadingZeroStringIds } from '../utils/graphEngine';
import {
  cleanOrgName,
  friendlyCaseName,
  friendlyTractName,
} from '../utils/uiAliases';
import { HintTooltip, InfoHint } from './HintTooltip';

interface Tab1IntakeReadinessProps {
  activeCase: CanonicalIntakeCase;
  routingData: RoutingRecommendationResponse;
  liveProviders?: CareNode[];
  submittedReceipts: MsdhForm1037SubmissionReceipt[];
  onApplyPreset: (preset: SampleFormPreset) => void;
  onUpdateCase: (updated: CanonicalIntakeCase) => void;
  onForm1037Submitted: (receipt: MsdhForm1037SubmissionReceipt) => void;
}

const CONCERN_DOMAINS: ConcernDomain[] = [
  'Expressive Speech/Language',
  'Social-Communication / Autism Screen',
  'Gross/Fine Motor & Speech Delay',
  'Global Developmental Delay / NICU Follow-Up',
  'Feeding & Adaptive Milestones',
];

const LANGUAGES: HomeLanguage[] = [
  'Spanish',
  'English',
  'Vietnamese',
  'Cantonese',
  'Arabic',
];

const MS_COUNTY_BY_TRACT: Record<string, string> = {
  '28011950100': 'Bolivar County (Cleveland / Rural Delta)',
  '28049001800': 'Hinds County (West Jackson Metro)',
  '28053950200': 'Humphreys County (Belzoni / Lower Delta)',
  '28083950300': 'Leflore County (Greenwood / Central Delta)',
  '28151000600': 'Washington County (Greenville / River Delta)',
  '28089030104': 'Madison County (North Jackson Suburban)',
};

const TRACT_CHIP_SHORT_LABELS: Record<string, string> = {
  '28011950100': 'Cleveland',
  '28049001800': 'West Jackson',
  '28053950200': 'Belzoni',
  '28083950300': 'Greenwood',
  '28151000600': 'Greenville',
  '28089030104': 'North Jackson',
};

const MS_COUNTIES = [
  'Bolivar County (Cleveland / Rural Delta)',
  'Hinds County (West Jackson Metro)',
  'Humphreys County (Belzoni / Lower Delta)',
  'Leflore County (Greenwood / Central Delta)',
  'Washington County (Greenville / River Delta)',
  'Madison County (North Jackson Suburban)',
];

const RANDOM_MS_CANDIDATES: {
  initials: string;
  age: number;
  geoid: string;
  clinicId: string;
  hubId: string;
  clinician: string;
  domain: ConcernDomain;
  notes: string;
  lang: HomeLanguage;
  medicaid: boolean;
  vehicle: boolean;
  consent: boolean;
  fastTrack: boolean;
  channel: TransmissionChannel;
}[] = [
  {
    initials: 'Camila V.',
    age: 31,
    geoid: '28049001800',
    clinicId: 'SYN-PROV-MS-002',
    hubId: 'SYN-PROV-MS-014',
    clinician: 'Dr. Marcus Holloway, MD — Jackson Metro Pediatrics',
    domain: 'Expressive Speech/Language',
    notes: 'Communication screening below cutoff at 31m checkup; Spanish household in West Jackson.',
    lang: 'Spanish',
    medicaid: true,
    vehicle: true,
    consent: true,
    fastTrack: false,
    channel: 'ehr_electronic_portal',
  },
  {
    initials: 'Elijah T.',
    age: 34,
    geoid: '28151000600',
    clinicId: 'SYN-PROV-MS-003',
    hubId: 'SYN-PROV-MS-012',
    clinician: 'Dr. Priya Nair, DO — River Delta Child Health',
    domain: 'Social-Communication / Autism Screen',
    notes: 'Positive autism screen at 34m; urgent 36-month cutoff window in Greenville.',
    lang: 'English',
    medicaid: true,
    vehicle: false,
    consent: false,
    fastTrack: false,
    channel: 'paper_fax',
  },
  {
    initials: 'Linh N.',
    age: 23,
    geoid: '28089030104',
    clinicId: 'SYN-PROV-MS-002',
    hubId: 'SYN-PROV-MS-014',
    clinician: 'Dr. Sarah Jenkins, NP — Central MS Child Screening',
    domain: 'Gross/Fine Motor & Speech Delay',
    notes: 'Delayed walking and fewer than 5 spoken words at 23m.',
    lang: 'Vietnamese',
    medicaid: false,
    vehicle: true,
    consent: true,
    fastTrack: false,
    channel: 'ehr_electronic_portal',
  },
  {
    initials: 'Sofia M.',
    age: 15,
    geoid: '28083950300',
    clinicId: 'SYN-PROV-MS-001',
    hubId: 'SYN-PROV-MS-012',
    clinician: 'Dr. Angela Vance, MD — Delta NICU Follow-Up Clinic',
    domain: 'Global Developmental Delay / NICU Follow-Up',
    notes: '27-week premature NICU graduate; automatic medical fast-track attached.',
    lang: 'Spanish',
    medicaid: true,
    vehicle: false,
    consent: true,
    fastTrack: true,
    channel: 'ehr_electronic_portal',
  },
  {
    initials: 'Micah B.',
    age: 29,
    geoid: '28053950200',
    clinicId: 'SYN-PROV-MS-001',
    hubId: 'SYN-PROV-MS-012',
    clinician: 'Dr. Darnell Brooks, MD — Humphreys Rural Health',
    domain: 'Feeding & Adaptive Milestones',
    notes: 'Feeding delay and expressive speech delay; no weekday family car.',
    lang: 'English',
    medicaid: true,
    vehicle: false,
    consent: false,
    fastTrack: false,
    channel: 'phone_voicemail',
  },
];

function extractChildShortName(displayLabel: string): string {
  const match = displayLabel.match(/\(([^,)]+)/);
  if (match && match[1]) {
    return match[1].trim();
  }
  return displayLabel;
}

function defaultScreeningNotesForCase(c: CanonicalIntakeCase): string {
  if (c.case_id === 'MS1037-2026-002') {
    return 'Positive autism screen (score 8/20) at 34-month visit; limited 2-word phrases.';
  }
  if (c.case_id === 'MS1037-2026-003') {
    return '28-week NICU graduate; motor and speech milestones below cutoff at 18 months.';
  }
  return 'Communication screening below cutoff at well-child visit (fewer than 10 spoken words).';
}

const PRESET_FRIENDLY_LABELS: Record<
  string,
  { title: string; tooltip: string }
> = {
  'MS1037-2026-001': {
    title: 'Mateo R. · 32m Rural Delta',
    tooltip:
      'Spanish-speaking Medicaid family in Bolivar County without a weekday car — needs bilingual center + scheduled ride.',
  },
  'MS1037-2026-002': {
    title: 'Camila V. · 34m Urgent Cutoff',
    tooltip:
      '34-month-old autism screen in West Jackson — only ~61 days left before aging out of Part C at 36 months.',
  },
  'MS1037-2026-003': {
    title: 'Jordan T. · 18m NICU Fast-Track',
    tooltip:
      'Premature NICU diagnosis attached — qualifies for direct 2-stop therapy placement in ~16 days.',
  },
};

export const Tab1IntakeReadiness: React.FC<Tab1IntakeReadinessProps> = ({
  activeCase,
  routingData,
  liveProviders,
  submittedReceipts,
  onApplyPreset,
  onUpdateCase,
  onForm1037Submitted,
}) => {
  const stateMeta = STATE_PROGRAMS.MS;
  const msProviders =
    liveProviders && liveProviders.length > 0
      ? liveProviders
      : getProvidersForState('MS');
  const clinics = msProviders.filter(
    (p) => p.node_role === 'Screening_Pediatric_Clinic'
  );
  const coordinatorHubs = msProviders.filter(
    (p) => p.node_role === 'Part_C_Intake_Coordinator'
  );
  const msTracts = ACS_TRACTS_BY_STATE.MS;
  const [randomCursor, setRandomCursor] = useState<number>(0);

  const [formViewMode, setFormViewMode] = useState<'FORM_1037' | 'PACKET_PREVIEW'>(
    'FORM_1037'
  );
  const [isBlankDraft, setIsBlankDraft] = useState(false);

  const [trackingId, setTrackingId] = useState<string>(activeCase.case_id);
  const [childInitials, setChildInitials] = useState<string>(() =>
    extractChildShortName(activeCase.child_Display_Label)
  );
  const [childDob, setChildDob] = useState<string>('2024-04-08');
  const [ageInput, setAgeInput] = useState<string>(
    String(activeCase.child_age_months)
  );
  const [msCounty, setMsCounty] = useState<string>(
    MS_COUNTY_BY_TRACT[activeCase.child_home_tract_geoid] ?? MS_COUNTIES[0]
  );
  const [tractGeoid, setTractGeoid] = useState<string>(
    activeCase.child_home_tract_geoid
  );
  const [originClinicId, setOriginClinicId] = useState<string>(
    activeCase.origin_clinic_id
  );
  const [referringClinician, setReferringClinician] = useState<string>(
    'Dr. Angela Vance, MD — Pediatric Primary Care'
  );
  const [coordinatorHubId, setCoordinatorHubId] = useState<string>(
    activeCase.coordinator_hub_id
  );
  const [inboundChannel, setInboundChannel] = useState<TransmissionChannel>(
    activeCase.inbound_channel
  );
  const [referralDate, setReferralDate] = useState<string>(
    activeCase.referral_received_date
  );
  const [concernDomain, setConcernDomain] = useState<ConcernDomain>(
    activeCase.concern_domain
  );
  const [screeningNotes, setScreeningNotes] = useState<string>(() =>
    defaultScreeningNotesForCase(activeCase)
  );
  const [qualifyingFastTrack, setQualifyingFastTrack] = useState<boolean>(
    activeCase.qualifying_medical_fast_track
  );
  const [homeLanguage, setHomeLanguage] = useState<HomeLanguage>(
    activeCase.primary_home_language
  );
  const [interpreterRequired, setInterpreterRequired] = useState<boolean>(
    activeCase.primary_home_language !== 'English'
  );
  const [medicaidRequired, setMedicaidRequired] = useState<boolean>(
    activeCase.medicaid_required
  );
  const [medicaidVerified, setMedicaidVerified] = useState<boolean>(true);
  const [hasVehicle, setHasVehicle] = useState<boolean>(activeCase.has_vehicle);
  const [writtenConsent, setWrittenConsent] = useState<boolean>(
    activeCase.written_eval_consent_obtained
  );

  const [rawPacketText, setRawPacketText] = useState<string>(
    activeCase.raw_referral_form_text
  );
  const [isParsingFax, setIsParsingFax] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  useEffect(() => {
    if (isBlankDraft) return;
    setTrackingId(activeCase.case_id);
    setChildInitials(extractChildShortName(activeCase.child_Display_Label));
    setAgeInput(String(activeCase.child_age_months));
    setMsCounty(
      MS_COUNTY_BY_TRACT[activeCase.child_home_tract_geoid] ?? MS_COUNTIES[0]
    );
    setTractGeoid(activeCase.child_home_tract_geoid);
    setOriginClinicId(activeCase.origin_clinic_id);
    setCoordinatorHubId(activeCase.coordinator_hub_id);
    setInboundChannel(activeCase.inbound_channel);
    setReferralDate(activeCase.referral_received_date);
    setConcernDomain(activeCase.concern_domain);
    setScreeningNotes(defaultScreeningNotesForCase(activeCase));
    setQualifyingFastTrack(activeCase.qualifying_medical_fast_track);
    setHomeLanguage(activeCase.primary_home_language);
    setInterpreterRequired(activeCase.primary_home_language !== 'English');
    setMedicaidRequired(activeCase.medicaid_required);
    setHasVehicle(activeCase.has_vehicle);
    setWrittenConsent(activeCase.written_eval_consent_obtained);
    setRawPacketText(activeCase.raw_referral_form_text);
  }, [activeCase, isBlankDraft]);

  const parsedAgeNumber =
    ageInput.trim() === '' ? Number.NaN : Number(ageInput.trim());
  const isAgeValid =
    Number.isInteger(parsedAgeNumber) &&
    parsedAgeNumber >= 0 &&
    parsedAgeNumber <= 35;

  const geoidCheck = validateLeadingZeroStringIds('MS', tractGeoid);

  const pushLiveDraftToActiveCase = (
    overrides?: Partial<CanonicalIntakeCase>
  ) => {
    const nextGeoid = overrides?.child_home_tract_geoid ?? tractGeoid;
    const nextAge =
      overrides?.child_age_months ??
      (isAgeValid ? parsedAgeNumber : activeCase.child_age_months);

    if (validateLeadingZeroStringIds('MS', nextGeoid).valid) {
      onUpdateCase({
        ...activeCase,
        case_id: trackingId || activeCase.case_id,
        coordinator_hub_id: coordinatorHubId,
        origin_clinic_id: originClinicId,
        child_age_months: nextAge,
        concern_domain: concernDomain,
        child_home_tract_geoid: nextGeoid,
        medicaid_required: medicaidRequired,
        primary_home_language: homeLanguage,
        has_vehicle: hasVehicle,
        inbound_channel: inboundChannel,
        written_eval_consent_obtained: writtenConsent,
        qualifying_medical_fast_track: qualifyingFastTrack,
        referral_received_date: referralDate || '2026-12-08',
        ...overrides,
      });
    }
  };

  const handleSelectScenarioPreset = (preset: SampleFormPreset) => {
    setIsBlankDraft(false);
    setValidationErrors([]);
    onApplyPreset(preset);
  };

  const handleStartBlankForm1037 = () => {
    setIsBlankDraft(true);
    setValidationErrors([]);
    setFormViewMode('FORM_1037');
    setTrackingId('');
    setChildInitials('');
    setChildDob('');
    setAgeInput('');
    setMsCounty(MS_COUNTIES[0]);
    setTractGeoid('');
    setReferringClinician('');
    setScreeningNotes('');
    setInboundChannel('ehr_electronic_portal');
    setHomeLanguage('Spanish');
    setInterpreterRequired(true);
    setMedicaidRequired(true);
    setMedicaidVerified(true);
    setHasVehicle(false);
    setWrittenConsent(false);
    setQualifyingFastTrack(false);
  };

  const handleGenerateDynamicMsCase = () => {
    const sample =
      RANDOM_MS_CANDIDATES[randomCursor % RANDOM_MS_CANDIDATES.length];
    const nextSeq = 210 + randomCursor;
    setRandomCursor((c) => c + 1);
    setIsBlankDraft(false);
    setValidationErrors([]);
    setFormViewMode('FORM_1037');

    const newCaseId = `MS1037-2026-${nextSeq}`;
    const countyName = MS_COUNTY_BY_TRACT[sample.geoid] ?? MS_COUNTIES[0];

    setTrackingId(newCaseId);
    setChildInitials(sample.initials);
    setAgeInput(String(sample.age));
    setMsCounty(countyName);
    setTractGeoid(sample.geoid);
    setOriginClinicId(sample.clinicId);
    setCoordinatorHubId(sample.hubId);
    setReferringClinician(sample.clinician);
    setConcernDomain(sample.domain);
    setScreeningNotes(sample.notes);
    setHomeLanguage(sample.lang);
    setInterpreterRequired(sample.lang !== 'English');
    setMedicaidRequired(sample.medicaid);
    setMedicaidVerified(sample.medicaid);
    setHasVehicle(sample.vehicle);
    setWrittenConsent(sample.consent);
    setQualifyingFastTrack(sample.fastTrack);
    setInboundChannel(sample.channel);

    onUpdateCase({
      ...activeCase,
      case_id: newCaseId,
      coordinator_hub_id: sample.hubId,
      origin_clinic_id: sample.clinicId,
      child_Display_Label: `${newCaseId} (${sample.initials}, ${sample.age}m — ${countyName})`,
      child_age_months: sample.age,
      concern_domain: sample.domain,
      child_home_tract_geoid: sample.geoid,
      medicaid_required: sample.medicaid,
      primary_home_language: sample.lang,
      has_vehicle: sample.vehicle,
      inbound_channel: sample.channel,
      written_eval_consent_obtained: sample.consent,
      qualifying_medical_fast_track: sample.fastTrack,
      referral_received_date: referralDate || '2026-12-08',
    });
  };

  const handleSubmitForm1037 = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errors: string[] = [];

    if (!childInitials.trim()) {
      errors.push('Child name or initials is required.');
    }
    if (!isAgeValid) {
      errors.push('Child age must be between 0 and 35 months.');
    }
    if (!geoidCheck.valid) {
      errors.push(
        'Select a Mississippi neighborhood area or enter a valid 11-digit code starting with 28.'
      );
    }
    if (!referringClinician.trim()) {
      errors.push('Referring clinician name is required.');
    }
    if (!screeningNotes.trim()) {
      errors.push('Screening summary or clinical notes are required.');
    }

    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    setIsSubmitting(true);
    try {
      const receipt = await submitMsdhForm1037({
        tracking_id: trackingId.trim() || undefined,
        child_initials_or_label: childInitials.trim(),
        child_dob: childDob.trim() || undefined,
        child_age_months: parsedAgeNumber,
        ms_county_name: msCounty,
        child_home_tract_geoid: tractGeoid,
        origin_clinic_id: originClinicId,
        referring_clinician_name: referringClinician.trim(),
        coordinator_hub_id: coordinatorHubId,
        inbound_channel: inboundChannel,
        referral_received_date: referralDate || '2026-12-08',
        concern_domain: concernDomain,
        screening_tool_and_notes: screeningNotes.trim(),
        qualifying_medical_fast_track: qualifyingFastTrack,
        primary_home_language: homeLanguage,
        interpreter_required: interpreterRequired,
        medicaid_required: medicaidRequired,
        ms_medicaid_id_verified: medicaidVerified,
        has_vehicle: hasVehicle,
        written_eval_consent_obtained: writtenConsent,
      });
      setIsBlankDraft(false);
      onForm1037Submitted(receipt);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleParseRawFax = async () => {
    setIsParsingFax(true);
    try {
      const parsed = await parseRawIntakeForm({
        raw_text: rawPacketText,
        state_code: 'MS',
        coordinator_hub_id: coordinatorHubId,
      });
      setIsBlankDraft(false);
      setValidationErrors([]);
      onUpdateCase(parsed);
      setFormViewMode('FORM_1037');
    } finally {
      setIsParsingFax(false);
    }
  };

  const liveFormattedPreview = formatOfficialMsdhForm1037Packet(
    {
      tracking_id: trackingId || 'MS1037-DRAFT',
      child_initials_or_label: childInitials || '[Pending Child]',
      child_dob: childDob || undefined,
      child_age_months: isAgeValid ? parsedAgeNumber : 0,
      ms_county_name: msCounty,
      child_home_tract_geoid: tractGeoid || '[Pending MS Area]',
      origin_clinic_id: originClinicId,
      referring_clinician_name: referringClinician || '[Pending Clinician]',
      coordinator_hub_id: coordinatorHubId,
      inbound_channel: inboundChannel,
      referral_received_date: referralDate || '2026-12-08',
      concern_domain: concernDomain,
      screening_tool_and_notes: screeningNotes || '[Pending Notes]',
      qualifying_medical_fast_track: qualifyingFastTrack,
      primary_home_language: homeLanguage,
      interpreter_required: interpreterRequired,
      medicaid_required: medicaidRequired,
      ms_medicaid_id_verified: medicaidVerified,
      has_vehicle: hasVehicle,
      written_eval_consent_obtained: writtenConsent,
    },
    trackingId || 'MS1037-DRAFT'
  );

  const tract = routingData.tract_context;
  const zeroVehicleAlert = !hasVehicle || tract.no_vehicle_rate >= 0.15;

  return (
    <div className="space-y-5">
      {/* Clean Top Bar: Title + Sample Presets + Random/Blank Actions */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-display font-bold text-slate-900">
              New Referral Intake
            </h1>
            <InfoHint
              position="bottom"
              align="left"
              label="About Mississippi First Steps Intake"
              text="Official Mississippi First Steps referral (Form 1037). Submitting starts the federal 45-calendar-day clock and blocks incomplete or mismatched handoffs before they enter the queue."
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <HintTooltip
              position="bottom"
              text="Generate a fresh realistic Mississippi referral with recalculated travel distances and clinic wait times."
            >
              <button
                type="button"
                onClick={handleGenerateDynamicMsCase}
                className="h-9 px-3 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-xs font-semibold text-indigo-900 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                <span>Randomize Case</span>
              </button>
            </HintTooltip>

            <HintTooltip
              position="bottom"
              align="right"
              text="Clear all fields to enter a brand-new referral from scratch."
            >
              <button
                type="button"
                onClick={handleStartBlankForm1037}
                className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  isBlankDraft
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                }`}
              >
                <FilePlus2 className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                <span>Blank Form</span>
              </button>
            </HintTooltip>
          </div>
        </div>

        {/* Compact Single-Line Sample Cases with Hover Tooltips */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">
            Sample Cases:
          </span>
          {SAMPLE_FORM_PRESETS.map((preset) => {
            const isSelected =
              !isBlankDraft && activeCase.case_id === preset.intake_case.case_id;
            const friendlyMeta = PRESET_FRIENDLY_LABELS[
              preset.intake_case.case_id
            ] ?? {
              title: preset.short_tag,
              tooltip: preset.highlight_callout,
            };

            return (
              <HintTooltip
                key={preset.preset_id}
                position="bottom"
                align="left"
                text={friendlyMeta.tooltip}
              >
                <button
                  type="button"
                  onClick={() => handleSelectScenarioPreset(preset)}
                  className={`h-8 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                      : 'border-slate-200 bg-slate-50 hover:bg-white text-slate-700'
                  }`}
                >
                  {friendlyMeta.title}
                </button>
              </HintTooltip>
            );
          })}

          {submittedReceipts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Logged ({submittedReceipts.length}):</span>
              </span>
              {submittedReceipts.map((rcpt) => (
                <HintTooltip
                  key={rcpt.receipt_id}
                  position="bottom"
                  align="right"
                  text={`45-Day Care Plan Due: ${rcpt.statutory_ifsp_due_date}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsBlankDraft(false);
                      setValidationErrors([]);
                      onUpdateCase(rcpt.intake_case);
                    }}
                    className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-emerald-950 text-[11px] font-semibold cursor-pointer"
                  >
                    {friendlyCaseName(
                      rcpt.intake_case.case_id,
                      rcpt.intake_case.child_Display_Label
                    )}
                  </button>
                </HintTooltip>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main 2-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Referral Form / Smart Fax Scan */}
        <section
          aria-label="Referral Form and Smart Fax Scanner"
          className="xl:col-span-7 bg-white rounded-lg border border-slate-200 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-display font-bold text-slate-900">
                Mississippi Referral Form
              </h2>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-medium text-slate-600">
                {childInitials || 'New Child'}
              </span>
            </div>

            {/* Mode Switch with Tooltips */}
            <div
              role="group"
              aria-label="Switch between Referral Form and Smart Fax Scan"
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <HintTooltip
                position="bottom"
                text="Fill or edit the structured referral form fields directly."
              >
                <button
                  type="button"
                  onClick={() => setFormViewMode('FORM_1037')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    formViewMode === 'FORM_1037'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Referral Form</span>
                </button>
              </HintTooltip>

              <HintTooltip
                position="bottom"
                align="right"
                text="Paste or inspect an inbound referral fax to extract and validate age, language, Medicaid, and concern in seconds."
              >
                <button
                  type="button"
                  onClick={() => {
                    setRawPacketText(liveFormattedPreview);
                    setFormViewMode('PACKET_PREVIEW');
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    formViewMode === 'PACKET_PREVIEW'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Smart Fax Scan</span>
                </button>
              </HintTooltip>
            </div>
          </div>

          {formViewMode === 'PACKET_PREVIEW' ? (
            <div className="space-y-3">
              <label
                htmlFor="raw-fax-textarea"
                className="block text-xs font-semibold text-slate-700"
              >
                Inbound Pediatric Referral Fax / Packet Text
              </label>
              <textarea
                id="raw-fax-textarea"
                rows={15}
                value={rawPacketText}
                onChange={(e) => setRawPacketText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-950 text-slate-100 font-mono text-xs p-3.5 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <div className="flex items-center justify-end">
                <HintTooltip
                  position="top"
                  align="right"
                  text="Extracts child age, language, Medicaid coverage, and developmental concern into the validated form so zero incomplete faxes enter the queue."
                >
                  <button
                    type="button"
                    onClick={handleParseRawFax}
                    disabled={isParsingFax}
                    className="h-9 px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isParsingFax ? 'Extracting...' : 'Extract & Validate Fax'}
                    </span>
                  </button>
                </HintTooltip>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitForm1037}
              noValidate
              className="space-y-4"
            >
              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-950 space-y-1"
                >
                  <div className="font-bold flex items-center gap-1.5 text-rose-900">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Please complete required referral fields:</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {validationErrors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Section 1: Clinic & Routing */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-100 w-full">
                  1. Referring Clinic &amp; Regional Hub
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="form1037-origin-clinic"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Pediatric Clinic *
                    </label>
                    <HintTooltip
                      position="top"
                      align="left"
                      text="Clinic where the developmental concern was spotted (Stop 1)."
                      className="w-full"
                    >
                      <select
                        id="form1037-origin-clinic"
                        value={originClinicId}
                        onChange={(e) => {
                          setOriginClinicId(e.target.value);
                          pushLiveDraftToActiveCase({
                            origin_clinic_id: e.target.value,
                          });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                      >
                        {clinics.map((c) => (
                          <option key={c.provider_id} value={c.provider_id}>
                            {cleanOrgName(
                              c.synthetic_organization_name,
                              c.provider_id
                            )}
                          </option>
                        ))}
                      </select>
                    </HintTooltip>
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-referring-clinician"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Referring Clinician *
                    </label>
                    <input
                      id="form1037-referring-clinician"
                      type="text"
                      required
                      placeholder="e.g., Dr. Angela Vance, MD"
                      value={referringClinician}
                      onChange={(e) => setReferringClinician(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-receiving-hub"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Receiving Intake Hub *
                    </label>
                    <HintTooltip
                      position="top"
                      align="left"
                      text="Regional First Steps intake office managing the 45-day deadline (Stop 2)."
                      className="w-full"
                    >
                      <select
                        id="form1037-receiving-hub"
                        value={coordinatorHubId}
                        onChange={(e) => {
                          setCoordinatorHubId(e.target.value);
                          pushLiveDraftToActiveCase({
                            coordinator_hub_id: e.target.value,
                          });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                      >
                        {coordinatorHubs.map((h) => (
                          <option key={h.provider_id} value={h.provider_id}>
                            {cleanOrgName(
                              h.synthetic_organization_name,
                              h.provider_id
                            )}
                          </option>
                        ))}
                      </select>
                    </HintTooltip>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="form1037-channel"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Delivery Method *
                      </label>
                      <HintTooltip
                        position="top"
                        text="How the clinic sent this referral. Digital Portal avoids ~10 days of paper fax delay."
                        className="w-full"
                      >
                        <select
                          id="form1037-channel"
                          value={inboundChannel}
                          onChange={(e) => {
                            const next = e.target.value as TransmissionChannel;
                            setInboundChannel(next);
                            pushLiveDraftToActiveCase({ inbound_channel: next });
                          }}
                          className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                        >
                          <option value="ehr_electronic_portal">Digital Portal</option>
                          <option value="paper_fax">Paper Fax</option>
                          <option value="phone_voicemail">Phone Call</option>
                        </select>
                      </HintTooltip>
                    </div>

                    <div>
                      <label
                        htmlFor="form1037-receipt-date"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Referral Date *
                      </label>
                      <input
                        id="form1037-receipt-date"
                        type="date"
                        required
                        value={referralDate}
                        onChange={(e) => {
                          setReferralDate(e.target.value);
                          pushLiveDraftToActiveCase({
                            referral_received_date: e.target.value,
                          });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 px-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </div>
                  </div>
                </div>
              </fieldset>

              {/* Section 2: Child & Community */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-100 w-full">
                  2. Child &amp; Community
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="form1037-child-label"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Child Name / Initials *
                    </label>
                    <input
                      id="form1037-child-label"
                      type="text"
                      required
                      placeholder="e.g., Mateo R."
                      value={childInitials}
                      onChange={(e) => setChildInitials(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-child-age"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Age (0–35 Months) *
                    </label>
                    <HintTooltip
                      position="top"
                      text="Early Intervention covers ages 0–35 months. Toddlers 30+ months trigger an age-out alert."
                      className="w-full"
                    >
                      <input
                        id="form1037-child-age"
                        type="number"
                        min={0}
                        max={35}
                        required
                        placeholder="0–35"
                        value={ageInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setAgeInput(raw);
                          const num = Number(raw);
                          if (
                            raw.trim() !== '' &&
                            Number.isInteger(num) &&
                            num >= 0 &&
                            num <= 35
                          ) {
                            pushLiveDraftToActiveCase({ child_age_months: num });
                          }
                        }}
                        className={`w-full h-9 rounded-lg border px-3 text-xs font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                          ageInput.trim() === '' || isAgeValid
                            ? 'border-slate-300 text-slate-900 focus:ring-indigo-600'
                            : 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-600'
                        }`}
                      />
                    </HintTooltip>
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-ms-county"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      County *
                    </label>
                    <select
                      id="form1037-ms-county"
                      value={msCounty}
                      onChange={(e) => setMsCounty(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                    >
                      {MS_COUNTIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="form1037-tract-geoid"
                        className="text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                      >
                        <span>Neighborhood Area *</span>
                        <InfoHint
                          position="top"
                          align="left"
                          text="Used to measure exact travel distance to nearby clinics and check local car-access rates."
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        {msTracts.map((t) => (
                          <HintTooltip
                            key={t.census_tract_geoid}
                            position="top"
                            text={`${friendlyTractName(t.census_tract_geoid)} (Code ${t.census_tract_geoid})`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setTractGeoid(t.census_tract_geoid);
                                if (MS_COUNTY_BY_TRACT[t.census_tract_geoid]) {
                                  setMsCounty(
                                    MS_COUNTY_BY_TRACT[t.census_tract_geoid]
                                  );
                                }
                                pushLiveDraftToActiveCase({
                                  child_home_tract_geoid: t.census_tract_geoid,
                                });
                              }}
                              className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer ${
                                tractGeoid === t.census_tract_geoid
                                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800 font-semibold'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {TRACT_CHIP_SHORT_LABELS[t.census_tract_geoid] ??
                                t.census_tract_geoid}
                            </button>
                          </HintTooltip>
                        ))}
                      </div>
                    </div>
                    <input
                      id="form1037-tract-geoid"
                      type="text"
                      maxLength={11}
                      required
                      placeholder="Select a community above or enter 11-digit MS code (28...)"
                      value={tractGeoid}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/[^\d]/g, '');
                        setTractGeoid(cleaned);
                        if (MS_COUNTY_BY_TRACT[cleaned]) {
                          setMsCounty(MS_COUNTY_BY_TRACT[cleaned]);
                        }
                        if (validateLeadingZeroStringIds('MS', cleaned).valid) {
                          pushLiveDraftToActiveCase({
                            child_home_tract_geoid: cleaned,
                          });
                        }
                      }}
                      className={`w-full h-9 rounded-lg border px-3 text-xs font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                        geoidCheck.valid
                          ? 'border-slate-300 text-slate-900 focus:ring-indigo-600'
                          : 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-600'
                      }`}
                    />
                    {!geoidCheck.valid ? (
                      <p className="mt-1 text-xs text-rose-700 font-medium">
                        Click a community button above or enter an 11-digit Mississippi area code starting with 28.
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-emerald-700 font-medium">
                        {friendlyTractName(tractGeoid, tract.tract_label)}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>

              {/* Section 3: Screening & Needs */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-100 w-full">
                  3. Developmental Concern &amp; Family Needs
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="form1037-concern-domain"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Developmental Concern *
                    </label>
                    <HintTooltip
                      position="top"
                      align="left"
                      text="Matches specialist capacity (e.g., speech therapist vs. autism diagnostics)."
                      className="w-full"
                    >
                      <select
                        id="form1037-concern-domain"
                        value={concernDomain}
                        onChange={(e) => {
                          const next = e.target.value as ConcernDomain;
                          setConcernDomain(next);
                          pushLiveDraftToActiveCase({ concern_domain: next });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                      >
                        {CONCERN_DOMAINS.map((dom) => (
                          <option key={dom} value={dom}>
                            {dom}
                          </option>
                        ))}
                      </select>
                    </HintTooltip>
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-home-language"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Family Home Language *
                    </label>
                    <HintTooltip
                      position="top"
                      text="Uses verified family language directly to lock in bilingual evaluation centers."
                      className="w-full"
                    >
                      <select
                        id="form1037-home-language"
                        value={homeLanguage}
                        onChange={(e) => {
                          const next = e.target.value as HomeLanguage;
                          setHomeLanguage(next);
                          setInterpreterRequired(next !== 'English');
                          pushLiveDraftToActiveCase({
                            primary_home_language: next,
                          });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                      >
                        {LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </HintTooltip>
                  </div>

                  <div className="md:col-span-2">
                    <label
                      htmlFor="form1037-screening-notes"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Screening Summary *
                    </label>
                    <textarea
                      id="form1037-screening-notes"
                      rows={2}
                      required
                      placeholder="Brief screening notes or milestone observations..."
                      value={screeningNotes}
                      onChange={(e) => setScreeningNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <HintTooltip
                      position="top"
                      align="left"
                      text="Filters out private-only clinics so Medicaid families never bounce after waiting."
                    >
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={medicaidRequired}
                          onChange={(e) => {
                            setMedicaidRequired(e.target.checked);
                            pushLiveDraftToActiveCase({
                              medicaid_required: e.target.checked,
                            });
                          }}
                          className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                        />
                        <span>Mississippi Medicaid</span>
                      </label>
                    </HintTooltip>

                    <HintTooltip
                      position="top"
                      text="When unchecked, trips over 25 km automatically attach a Medicaid ride or mobile visit."
                    >
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hasVehicle}
                          onChange={(e) => {
                            setHasVehicle(e.target.checked);
                            pushLiveDraftToActiveCase({
                              has_vehicle: e.target.checked,
                            });
                          }}
                          className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                        />
                        <span>Family Car Available</span>
                      </label>
                    </HintTooltip>

                    <HintTooltip
                      position="top"
                      align="left"
                      text="Qualifying NICU or medical diagnosis allows skipping separate evaluation for a 16-day direct therapy start."
                    >
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={qualifyingFastTrack}
                          onChange={(e) => {
                            setQualifyingFastTrack(e.target.checked);
                            pushLiveDraftToActiveCase({
                              qualifying_medical_fast_track: e.target.checked,
                            });
                          }}
                          className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                        />
                        <span>NICU / Medical Fast-Track</span>
                      </label>
                    </HintTooltip>

                    <HintTooltip
                      position="top"
                      text="Not needed to start Day 0 referral clock, but required before Stop 3 evaluation (+3d buffer if pending)."
                    >
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={writtenConsent}
                          onChange={(e) => {
                            setWrittenConsent(e.target.checked);
                            pushLiveDraftToActiveCase({
                              written_eval_consent_obtained: e.target.checked,
                            });
                          }}
                          className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                        />
                        <span>Evaluation Consent Signed</span>
                      </label>
                    </HintTooltip>
                  </div>
                </div>
              </fieldset>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end">
                <HintTooltip
                  position="top"
                  align="right"
                  text="Logs the referral into the Coordinator Queue and computes verified under-45-day care paths."
                >
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-10 px-5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isSubmitting ? 'Submitting...' : 'Submit & Find Routes'}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </HintTooltip>
              </div>
            </form>
          )}
        </section>

        {/* RIGHT PANEL: Compact Deadline, Instant Preview, Checks & Community Snapshot */}
        <section
          aria-label="Deadline and Instant Route Preview"
          className="xl:col-span-5 space-y-4"
        >
          {/* 1. 45-Day Clock */}
          <div
            className={`rounded-lg border p-4 space-y-3 ${
              routingData.age_out_cliff_level === 'CRITICAL'
                ? 'bg-rose-50/70 border-rose-300'
                : routingData.age_out_cliff_level === 'WARNING'
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Clock className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                <span>45-Day Care Plan Clock</span>
                <InfoHint
                  position="bottom"
                  text="Federal rule requires evaluation and an initial family service plan within 45 calendar days, before the child turns 36 months."
                />
              </div>
              <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                Due {routingData.statutory_due_date}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded border border-slate-200/80 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Legal Limit</div>
                <div className="text-base font-display font-bold text-slate-900 tabular-nums">
                  45 Days
                </div>
                <div className="text-[11px] text-slate-500">
                  MS baseline: {stateMeta.timely_ifsp_pct}% on-time
                </div>
              </div>
              <div className="rounded border border-slate-200/80 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Until 36m Cutoff</div>
                <div
                  className={`text-base font-display font-bold tabular-nums ${
                    routingData.age_out_cliff_level === 'CRITICAL'
                      ? 'text-rose-700'
                      : routingData.age_out_cliff_level === 'WARNING'
                      ? 'text-amber-700'
                      : 'text-slate-900'
                  }`}
                >
                  ~{routingData.days_until_36m_age_out} Days
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Child is {activeCase.child_age_months} mos
                </div>
              </div>
            </div>

            {activeCase.child_age_months >= 30 && (
              <div
                className={`rounded border px-3 py-2 text-xs flex items-center gap-2 ${
                  routingData.age_out_cliff_level === 'CRITICAL'
                    ? 'bg-rose-100/80 border-rose-300 text-rose-950'
                    : 'bg-amber-100/70 border-amber-300 text-amber-950'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-medium">
                  Age-out risk at {activeCase.child_age_months}m — old fax path exceeds 36m cutoff.
                </span>
              </div>
            )}
          </div>

          {/* 2. Instant Route Preview */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2.5 tabular-nums">
            {(() => {
              const primaryRoute =
                routingData.recommended_paths.find((p) => p.is_recommended) ??
                routingData.recommended_paths[0];
              const targetHub =
                primaryRoute.nodes[2] ??
                primaryRoute.nodes[primaryRoute.nodes.length - 1];
              const centerAlias = cleanOrgName(
                targetHub.synthetic_organization_name,
                targetHub.provider_id
              );

              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-display font-bold text-slate-900">
                        Instant Route Preview
                      </h3>
                      <InfoHint
                        position="top"
                        text={`Best match: ${centerAlias} (${targetHub.distance_km.toFixed(1)} km, queue ${targetHub.active_waitlist_count}/${targetHub.monthly_slot_capacity}). Includes +${routingData.pipeline_execution?.consent_hold_days_applied ?? 0}d consent buffer.`}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700">
                      {routingData.pipeline_execution
                        ?.candidate_combinations_evaluated ?? 15}{' '}
                      routes checked
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded border border-slate-200 p-2">
                      <div className="text-[11px] text-slate-500">Best Route</div>
                      <div className="text-sm font-mono font-bold text-emerald-700">
                        {primaryRoute.total_expected_days} Days
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 p-2">
                      <div className="text-[11px] text-slate-500">Old Fax Path</div>
                      <div className="text-sm font-mono font-bold text-rose-700">
                        {routingData.counterfactual_status_quo.total_expected_days} Days
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 p-2">
                      <div className="text-[11px] text-slate-500">Distance</div>
                      <div className="text-sm font-mono font-bold text-slate-900">
                        {primaryRoute.max_travel_km.toFixed(1)} km
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* 3. Pre-Send Safeguards (Tooltips Instead of Paragraph) */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Pre-Send Safeguards
              </h3>
              <InfoHint
                position="top"
                align="right"
                text="Referral submission opens the 45-day clock immediately without waiting on signatures; parent consent is verified before Stop 3 evaluation."
              />
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-700">1. 45-Day Referral Clock</span>
                <span className="font-semibold text-emerald-700">Ready</span>
              </div>

              <label className="flex items-center justify-between py-1.5 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={writtenConsent}
                    onChange={(e) => {
                      setWrittenConsent(e.target.checked);
                      pushLiveDraftToActiveCase({
                        written_eval_consent_obtained: e.target.checked,
                      });
                    }}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span>2. Parent Evaluation Consent</span>
                </span>
                <span
                  className={`font-semibold ${
                    writtenConsent ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {writtenConsent ? 'Signed' : 'Pending (+3d)'}
                </span>
              </label>

              <label className="flex items-center justify-between py-1.5 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={medicaidVerified}
                    onChange={(e) => setMedicaidVerified(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span>3. Medicaid Clinic Filter</span>
                </span>
                <span className="font-semibold text-emerald-700">
                  {medicaidVerified ? 'Locked' : 'Pending'}
                </span>
              </label>

              <label className="flex items-center justify-between py-1.5 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={interpreterRequired}
                    onChange={(e) => setInterpreterRequired(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span>4. {homeLanguage} Bilingual Filter</span>
                </span>
                <span className="font-semibold text-emerald-700">
                  {interpreterRequired ? 'Locked' : 'Standard'}
                </span>
              </label>
            </div>
          </div>

          {/* 4. Compact Community Snapshot */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Community Snapshot
              </h3>
              <span className="text-xs text-slate-500">
                {friendlyTractName(tract.census_tract_geoid, tract.tract_label)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="rounded border border-slate-200 p-2">
                <div className="text-[11px] text-slate-500">Child Poverty</div>
                <div className="text-sm font-mono font-bold text-slate-900">
                  {(tract.poverty_rate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded border border-slate-200 p-2">
                <div className="text-[11px] text-slate-500">No Car Access</div>
                <div
                  className={`text-sm font-mono font-bold ${
                    tract.no_vehicle_rate >= 0.15
                      ? 'text-amber-700'
                      : 'text-slate-900'
                  }`}
                >
                  {(tract.no_vehicle_rate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded border border-slate-200 p-2">
                <div className="text-[11px] text-slate-500">Kids Under 5</div>
                <div className="text-sm font-mono font-bold text-slate-900">
                  {tract.children_under_5_count}
                </div>
              </div>
            </div>

            {zeroVehicleAlert && (
              <HintTooltip
                position="top"
                text="Trips over 25 km automatically include a scheduled Medicaid ride or mobile visit so car-free families never miss appointments."
                className="w-full"
              >
                <div className="w-full rounded border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 flex items-center gap-2 cursor-help">
                  <Car className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                  <span className="font-medium">
                    No-Car Ride Support Active (&gt;25 km trips covered)
                  </span>
                </div>
              </HintTooltip>
            )}

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <HintTooltip
                position="top"
                align="left"
                text="Race and ethnicity columns are strictly excluded from route selection and checked only in the post-routing fairness audit."
              >
                <span className="inline-flex items-center gap-1 text-emerald-800 font-medium cursor-help">
                  <Lock className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                  <span>Fairness Lock Active</span>
                </span>
              </HintTooltip>

              <HintTooltip
                position="top"
                align="right"
                text={`Uses verified family home language + bilingual clinic staffing (Statewide non-English screening rate: ${routingData.nsch_language_stratum.developmental_screening_rate_pct}% vs ${routingData.nsch_english_reference.developmental_screening_rate_pct}% English).`}
              >
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium cursor-help">
                  <CheckCircle2 className="w-3 h-3 text-indigo-700" aria-hidden="true" />
                  <span>Verified Family Language</span>
                </span>
              </HintTooltip>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
