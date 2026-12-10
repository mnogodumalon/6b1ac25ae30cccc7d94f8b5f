import type { Antworten, Teilnahmen, Terminvorschlaege } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface AntwortenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Antworten;
  /** N:1-Ziel „Teilnahmen": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  teilnahmenList: Teilnahmen[];
  /** Klick auf die Teilnahmen-Relation → overlay.push auf dessen Detail. */
  onOpenTeilnahmen?: (record: Teilnahmen) => void;
  /** N:1-Ziel „Terminvorschlaege": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  terminvorschlaegeList: Terminvorschlaege[];
  /** Klick auf die Terminvorschlaege-Relation → overlay.push auf dessen Detail. */
  onOpenTerminvorschlaege?: (record: Terminvorschlaege) => void;
}

export function AntwortenDetails({
  record,
  teilnahmenList,
  onOpenTeilnahmen,
  terminvorschlaegeList,
  onOpenTerminvorschlaege,
}: AntwortenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const teilnahmeTarget = teilnahmenList.find(r => r.record_id === extractRecordId(record.fields.teilnahme));
  const terminTarget = terminvorschlaegeList.find(r => r.record_id === extractRecordId(record.fields.termin));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('antworten', 'auswahl')} value={record.fields.auswahl} format="pill" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={2}>
        <RecordRelation
          label={fieldLabel('antworten', 'teilnahme')}
          name={teilnahmeTarget ? (displayNameOf('teilnahmen', teilnahmeTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[teilnahmeTarget?.fields.nachname, teilnahmeTarget?.fields.eindeutiger_schluessel].filter(Boolean).join(' · ') || undefined}
          onClick={teilnahmeTarget && onOpenTeilnahmen ? () => onOpenTeilnahmen!(teilnahmeTarget!) : undefined}
        />
        <RecordRelation
          label={fieldLabel('antworten', 'termin')}
          name={terminTarget ? (displayNameOf('terminvorschlaege', terminTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={undefined}
          onClick={terminTarget && onOpenTerminvorschlaege ? () => onOpenTerminvorschlaege!(terminTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.ANTWORTEN} recordId={record.record_id} readOnly={!perms.canWrite('antworten')} />
    </>
  );
}
