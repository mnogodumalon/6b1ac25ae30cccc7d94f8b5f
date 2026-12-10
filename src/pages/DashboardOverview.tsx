import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconPlus, IconUsers, IconMapPin, IconTrophy, IconCircleCheck, IconListCheck } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, decided, countOf } from '@/config/plan';
import type { EnrichedUmfragen, EnrichedTerminvorschlaege } from '@/types/enriched';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { useClock, gruss, namen } from '@/lib/polish';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { submissionsOf, topOne } from '@/lib/journey';
import { RecordDoorLink } from '@/components/widgets/RecordDoorLink';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { Button } from '@/components/ui/button';

type Filter = 'all' | 'offen' | 'geschlossen';
type Tally = { ja: number; vielleicht: number; nein: number };

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { teilnahmen, antworten } = data;
  const clock = useClock();
  const [filter, setFilter] = useState<Filter>('all');

  const finalFooter = (id: string) => flowActionFor('umfragen', 'finaler_termin', id);
  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type !== 'umfragen') return undefined;
      const r = top.record;
      const go = r.fields.status && lookupKey(r.fields.status) === 'offen' ? finalFooter(r.record_id) : null;
      return go ? { label: tx('Finalen Termin festlegen & schließen'), onClick: go } : undefined;
    },
  });
  const umfragen = crud.enriched.umfragen;
  const termine = crud.enriched.terminvorschlaege;

  const tallies = useMemo(() => {
    const m = new Map<string, Tally>();
    for (const a of antworten) {
      const tid = extractRecordId(a.fields.termin);
      if (!tid) continue;
      const t = m.get(tid) ?? { ja: 0, vielleicht: 0, nein: 0 };
      const k = lookupKey(a.fields.auswahl);
      if (k === 'ja' || k === 'vielleicht' || k === 'nein') t[k] += 1;
      m.set(tid, t);
    }
    return m;
  }, [antworten]);

  const info = useMemo(() => {
    return umfragen.map((u) => {
      const opts: EnrichedTerminvorschlaege[] = termine
        .filter((t) => extractRecordId(t.fields.umfrage) === u.record_id)
        .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''));
      const tn = teilnahmen.filter((t) => extractRecordId(t.fields.umfrage) === u.record_id);
      const subs = submissionsOf(tn, { key: 'eindeutiger_schluessel', names: ['vorname', 'nachname'] });
      const tally = (o: EnrichedTerminvorschlaege): Tally => tallies.get(o.record_id) ?? { ja: 0, vielleicht: 0, nein: 0 };
      const top = topOne(opts, [(o) => tally(o).ja, (o) => tally(o).vielleicht], (o) => o.fields.beginn);
      const isOpen = lookupKey(u.fields.status) !== 'geschlossen';
      const finalId = decided('umfragen', 'finaler_termin', u.fields) ? extractRecordId(u.fields.finaler_termin) : null;
      return { u, opts, count: subs.length, names: tn.map((t) => t.fields.vorname ?? ''), tally, top: top && tally(top).ja > 0 ? top : null, isOpen, finalId };
    });
  }, [umfragen, termine, teilnahmen, tallies]);

  const loc = { locale: dateFnsLocale() };
  const slot = (t: EnrichedTerminvorschlaege) => {
    if (!t.fields.beginn) return '—';
    const b = parseISO(t.fields.beginn);
    const e = t.fields.ende ? parseISO(t.fields.ende) : null;
    const day = format(b, 'EEE dd.MM.', loc);
    const from = format(b, 'HH:mm');
    if (!e) return `${day} ${from}`;
    const sameDay = format(b, 'yyyy-MM-dd') === format(e, 'yyyy-MM-dd');
    return sameDay ? `${day} ${from}–${format(e, 'HH:mm')}` : `${day} ${from} – ${format(e, 'EEE dd.MM. HH:mm', loc)}`;
  };

  const open = info.filter((i) => i.isOpen);
  const closed = info.filter((i) => !i.isOpen);
  const shown = filter === 'all' ? info : filter === 'offen' ? open : closed;
  const waiting = open.filter((i) => i.count > 0);
  const lonely = open.filter((i) => i.count === 0);
  const openVotes = open.reduce((s, i) => s + i.count, 0);

  const openFlow = () => { window.location.hash = '/intents/umfrage-anlegen'; };
  const closeFlow = (id: string) => flowActionFor('umfragen', 'finaler_termin', id);

  const context = open.length === 0
    ? tx('Keine offene Umfrage — leg eine neue an, um Termine abzustimmen.')
    : waiting.length > 0
      ? tx`Es läuft: ${namen(open.map((i) => i.u.fields.titel ?? ''))} — bei ${namen(waiting.map((i) => i.u.fields.titel ?? ''))} gibt es schon Antworten.`
      : tx`Es läuft: ${namen(open.map((i) => i.u.fields.titel ?? ''))} — noch hat niemand abgestimmt.`;

  const pill = (n: number, cls: string, label: string) => (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{n} {label}</span>
  );

  const card = (i: (typeof info)[number]) => (
    <div key={i.u.record_id} className="rounded-xl border bg-card overflow-hidden">
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <button type="button" className="min-w-0 text-left" onClick={() => crud.umfragen.openDetail(i.u)}>
            <div className="font-semibold truncate">{i.u.fields.titel}</div>
            <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              {i.u.fields.ort && <span className="inline-flex items-center gap-1 min-w-0"><IconMapPin size={14} className="shrink-0" /><span className="truncate">{i.u.fields.ort}</span></span>}
              <span className="inline-flex items-center gap-1"><IconUsers size={14} className="shrink-0" />{countOf('teilnahmen', i.count, appLabel('teilnahmen'))}</span>
            </div>
          </button>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${i.isOpen ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-muted-foreground'}`}>
            {i.isOpen ? tx('Offen') : tx('Geschlossen')}
          </span>
        </div>

        {i.opts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx('Noch keine Terminvorschläge.')}</p>
        ) : (
          <ul className="space-y-2">
            {i.opts.map((o) => {
              const t = i.tally(o);
              const isTop = i.top?.record_id === o.record_id;
              const isFinal = i.finalId === o.record_id;
              return (
                <li key={o.record_id}>
                  <button
                    type="button"
                    onClick={() => crud.terminvorschlaege.openDetail(o)}
                    className={`w-full rounded-lg border p-3 text-left flex flex-wrap items-center justify-between gap-2 ${isFinal ? 'border-emerald-500 bg-emerald-50' : isTop ? 'border-primary bg-primary/5' : 'bg-background'}`}
                  >
                    <span className="min-w-0 text-sm font-medium">
                      {slot(o)}
                      {isFinal && <span className="ml-2 inline-flex items-center gap-1 text-xs text-emerald-700"><IconCircleCheck size={14} />{tx('Final')}</span>}
                      {isTop && !isFinal && <span className="ml-2 inline-flex items-center gap-1 text-xs text-primary"><IconTrophy size={14} />{tx('Meiste Ja')}</span>}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      {pill(t.ja, 'bg-emerald-100 text-emerald-700', tx('Ja'))}
                      {pill(t.vielleicht, 'bg-amber-100 text-amber-700', tx('Vielleicht'))}
                      {pill(t.nein, 'bg-muted text-muted-foreground', tx('Nein'))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {i.isOpen && closeFlow(i.u.record_id) && i.count > 0 && (
          <Button size="sm" className="w-full sm:w-auto" onClick={closeFlow(i.u.record_id)!}>
            {tx('Finalen Termin festlegen & schließen')}
          </Button>
        )}
      </div>
      <div className="border-t bg-muted/30 p-4">
        <RecordDoorLink page="termin-abstimmen" recordId={i.u.record_id} qr />
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <Button onClick={openFlow} className="w-full sm:w-auto"><IconPlus size={16} className="shrink-0" />{tx('Neue Umfrage')}</Button>
      </div>

      <DashboardGrid
        variant="split"
        kpis={
          <StatStrip>
            <StatStripItem title={tx('Offen')} value={open.length} icon={<IconListCheck size={16} />} tone={open.length > 0 ? 'primary' : 'default'}
              onClick={() => setFilter((f) => (f === 'offen' ? 'all' : 'offen'))} active={filter === 'offen'} />
            <StatStripItem title={tx('Geschlossen')} value={closed.length} icon={<IconCircleCheck size={16} />}
              onClick={() => setFilter((f) => (f === 'geschlossen' ? 'all' : 'geschlossen'))} active={filter === 'geschlossen'} />
            <StatStripItem title={tx('Teilnahmen (offen)')} value={openVotes} icon={<IconUsers size={16} />} />
          </StatStrip>
        }
        aside={
          <>
            <WorkList
              title={tx('Bereit zur Entscheidung')}
              items={waiting.map((i) => {
                const go = closeFlow(i.u.record_id);
                return {
                  id: i.u.record_id,
                  title: i.u.fields.titel ?? '',
                  secondLine: <span className="text-muted-foreground">{i.top ? tx`Vorn: ${slot(i.top)}` : countOf('teilnahmen', i.count, appLabel('teilnahmen'))}</span>,
                  action: go ? { label: tx('Abschließen'), onClick: go } : undefined,
                };
              })}
              onItemClick={(id) => { const r = umfragen.find((x: EnrichedUmfragen) => x.record_id === id); if (r) crud.umfragen.openDetail(r); }}
              empty={{ text: tx('Noch keine Antworten zum Auswerten.'), action: { label: tx('Neue Umfrage'), onClick: openFlow } }}
            />
            <WorkList
              title={tx('Wartet auf erste Stimme')}
              items={lonely.map((i) => ({
                id: i.u.record_id,
                title: i.u.fields.titel ?? '',
                secondLine: <span className="text-muted-foreground">{countOf('terminvorschlaege', i.opts.length, appLabel('terminvorschlaege'))}</span>,
              }))}
              onItemClick={(id) => { const r = umfragen.find((x: EnrichedUmfragen) => x.record_id === id); if (r) crud.umfragen.openDetail(r); }}
              empty={{ text: tx('Jede offene Umfrage hat schon Antworten.') }}
            />
          </>
        }
        primary={
          <div className="space-y-4">
            {shown.length === 0 ? (
              <div className="rounded-xl border bg-card p-8 text-center space-y-3">
                <IconListCheck size={48} className="mx-auto text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{info.length === 0 ? tx('Lege deine erste Umfrage an und teile den Link.') : tx('Keine Umfrage in dieser Ansicht.')}</p>
                <Button onClick={openFlow}>{tx('Neue Umfrage')}</Button>
              </div>
            ) : shown.map(card)}
          </div>
        }
      />
      {crud.surfaces}
    </div>
  );
}
