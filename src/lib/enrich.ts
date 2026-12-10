import type { EnrichedAntworten, EnrichedTeilnahmen, EnrichedTerminvorschlaege, EnrichedUmfragen } from '@/types/enriched';
import type { Antworten, Teilnahmen, Terminvorschlaege, Umfragen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface UmfragenMaps {
  terminvorschlaegeMap: Map<string, Terminvorschlaege>;
}

export function enrichUmfragen(
  umfragen: Umfragen[],
  maps: UmfragenMaps
): EnrichedUmfragen[] {
  return umfragen.map(r => ({
    ...r,
    finaler_terminName: resolveDisplay(r.fields.finaler_termin, maps.terminvorschlaegeMap, 'beginn'),
  }));
}

interface TerminvorschlaegeMaps {
  umfragenMap: Map<string, Umfragen>;
}

export function enrichTerminvorschlaege(
  terminvorschlaege: Terminvorschlaege[],
  maps: TerminvorschlaegeMaps
): EnrichedTerminvorschlaege[] {
  return terminvorschlaege.map(r => ({
    ...r,
    umfrageName: resolveDisplay(r.fields.umfrage, maps.umfragenMap, 'titel'),
  }));
}

interface TeilnahmenMaps {
  umfragenMap: Map<string, Umfragen>;
}

export function enrichTeilnahmen(
  teilnahmen: Teilnahmen[],
  maps: TeilnahmenMaps
): EnrichedTeilnahmen[] {
  return teilnahmen.map(r => ({
    ...r,
    umfrageName: resolveDisplay(r.fields.umfrage, maps.umfragenMap, 'titel'),
  }));
}

interface AntwortenMaps {
  teilnahmenMap: Map<string, Teilnahmen>;
  terminvorschlaegeMap: Map<string, Terminvorschlaege>;
}

export function enrichAntworten(
  antworten: Antworten[],
  maps: AntwortenMaps
): EnrichedAntworten[] {
  return antworten.map(r => ({
    ...r,
    teilnahmeName: resolveDisplay(r.fields.teilnahme, maps.teilnahmenMap, 'vorname', 'nachname'),
    terminName: resolveDisplay(r.fields.termin, maps.terminvorschlaegeMap, 'beginn'),
  }));
}
